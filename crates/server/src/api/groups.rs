use axum::{
    extract::{Extension, Json, Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};

use crate::{
    api::{
        FieldIssues, MAX_NAME_BYTES, OptionalField, auth::now_ms, default_enabled, forbidden_error,
        json_rejection, reject_null, require_positive_id, session::Authenticated, validation,
    },
    error::{ApiError, FieldIssue, RequestId},
    state::AppState,
    store::groups::{self, GroupRow},
};

const MAX_DESCRIPTION_BYTES: usize = 4096;

pub(crate) fn multiplier_to_micros(value: f64) -> Result<i64, &'static str> {
    if !value.is_finite() || !(0.0..=1000.0).contains(&value) {
        return Err("must be between 0 and 1000");
    }
    let scaled = value * 1_000_000.0;
    let rounded = scaled.round();
    if (scaled - rounded).abs() > 0.000_001 {
        return Err("must have at most six decimal places");
    }
    Ok(rounded as i64)
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct ListQuery {
    #[serde(default)]
    scope: Option<Scope>,
}

/// `?scope=self` answers "which groups may I use", which every role needs for
/// its own AccessKeys. It is deliberately independent of the management read
/// permission, so it never widens what a role can see.
#[derive(Debug, Deserialize, PartialEq, Eq)]
enum Scope {
    #[serde(rename = "self")]
    Own,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CreateGroup {
    name: String,
    #[serde(default)]
    description: String,
    #[serde(default = "default_enabled")]
    enabled: bool,
    #[serde(default = "default_multiplier")]
    multiplier: f64,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PatchGroup {
    #[serde(default)]
    name: OptionalField<String>,
    #[serde(default)]
    description: OptionalField<String>,
    #[serde(default)]
    enabled: OptionalField<bool>,
    #[serde(default)]
    multiplier: OptionalField<f64>,
}

#[derive(Debug, Serialize)]
pub(crate) struct GroupResponse {
    id: i64,
    name: String,
    description: String,
    enabled: bool,
    multiplier: f64,
    created_at_ms: i64,
    updated_at_ms: i64,
}

#[derive(Serialize)]
pub(crate) struct GroupCollection {
    items: Vec<GroupResponse>,
}

pub(crate) async fn list(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Query(query): Query<ListQuery>,
) -> Result<Json<GroupCollection>, ApiError> {
    let rows =
        if query.scope == Some(Scope::Own) || !authenticated.actor.role.can_read_all_groups() {
            groups::list_for_user(&state.stores.control, authenticated.actor.id).await
        } else {
            groups::list_all(&state.stores.control).await
        }
        .map_err(|error| ApiError::database(error, request_id))?;
    Ok(Json(GroupCollection {
        items: rows.into_iter().map(GroupResponse::from).collect(),
    }))
}

pub(crate) async fn get(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
) -> Result<Json<GroupResponse>, ApiError> {
    let id = require_positive_id(id, request_id)?;
    let row = if authenticated.actor.role.can_read_all_groups() {
        groups::get(&state.stores.control, id).await
    } else {
        groups::get_for_user(&state.stores.control, id, authenticated.actor.id).await
    }
    .map_err(|error| ApiError::database(error, request_id))?
    .ok_or_else(|| ApiError::not_found(request_id))?;
    Ok(Json(row.into()))
}

pub(crate) async fn create(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    payload: Result<Json<CreateGroup>, axum::extract::rejection::JsonRejection>,
) -> Response {
    if !authenticated.actor.role.can_manage_groups() {
        return forbidden_error(request_id).into_response();
    }
    let Json(mut request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => return json_rejection(rejection, request_id),
    };
    request.name = request.name.trim().to_owned();
    let multiplier_micros = match validate_create(&request) {
        Ok(multiplier) => multiplier,
        Err(fields) => return validation(request_id, fields),
    };
    match groups::create(
        &state.stores.control,
        &request.name,
        &request.description,
        request.enabled,
        multiplier_micros,
        now_ms(),
    )
    .await
    {
        Ok(row) => (StatusCode::CREATED, Json(GroupResponse::from(row))).into_response(),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

pub(crate) async fn patch(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
    payload: Result<Json<PatchGroup>, axum::extract::rejection::JsonRejection>,
) -> Response {
    if !authenticated.actor.role.can_manage_groups() {
        return forbidden_error(request_id).into_response();
    }
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    let Json(request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => return json_rejection(rejection, request_id),
    };
    let fields = validate_patch_shape(&request);
    if !fields.is_empty() {
        return validation(request_id, fields);
    }
    let current = match groups::get(&state.stores.control, id).await {
        Ok(Some(row)) => row,
        Ok(None) => return ApiError::not_found(request_id).into_response(),
        Err(error) => return ApiError::database(error, request_id).into_response(),
    };
    let mut name = current.name;
    let mut description = current.description;
    let mut enabled = current.enabled;
    let mut multiplier_micros = current.multiplier_micros;
    if let Some(value) = request.name.into_value() {
        name = value.trim().to_owned();
    }
    if let Some(value) = request.description.into_value() {
        description = value;
    }
    if let Some(value) = request.enabled.into_value() {
        enabled = value;
    }
    if let Some(value) = request.multiplier.into_value() {
        multiplier_micros = multiplier_to_micros(value).expect("multiplier was validated above");
    }
    match groups::update(
        &state.stores.control,
        id,
        &name,
        &description,
        enabled,
        multiplier_micros,
        now_ms(),
    )
    .await
    {
        Ok(Some(row)) => Json(GroupResponse::from(row)).into_response(),
        Ok(None) => ApiError::not_found(request_id).into_response(),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

pub(crate) async fn delete(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
) -> Response {
    if !authenticated.actor.role.can_manage_groups() {
        return forbidden_error(request_id).into_response();
    }
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    match groups::soft_delete(&state.stores.control, id, now_ms()).await {
        Ok(true) => StatusCode::NO_CONTENT.into_response(),
        Ok(false) => ApiError::not_found(request_id).into_response(),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

impl From<GroupRow> for GroupResponse {
    fn from(row: GroupRow) -> Self {
        Self {
            id: row.id,
            name: row.name,
            description: row.description,
            enabled: row.enabled,
            multiplier: row.multiplier_micros as f64 / 1_000_000.0,
            created_at_ms: row.created_at_ms,
            updated_at_ms: row.updated_at_ms,
        }
    }
}

fn validate_create(request: &CreateGroup) -> Result<i64, FieldIssues> {
    let mut fields = validate_name(&request.name);
    fields.extend(validate_description(&request.description));
    fields.extend(validate_multiplier(request.multiplier));
    if !fields.is_empty() {
        return Err(fields);
    }
    Ok(multiplier_to_micros(request.multiplier).expect("multiplier was validated above"))
}

fn validate_patch_shape(request: &PatchGroup) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if request_is_empty(request) {
        fields.insert(
            "/body".to_owned(),
            FieldIssue::new("required", "must submit at least one field"),
        );
    }
    reject_null(&mut fields, "/name", &request.name);
    reject_null(&mut fields, "/description", &request.description);
    reject_null(&mut fields, "/enabled", &request.enabled);
    reject_null(&mut fields, "/multiplier", &request.multiplier);
    if let Some(name) = request.name.value() {
        fields.extend(validate_name(name.trim()));
    }
    if let Some(description) = request.description.value() {
        fields.extend(validate_description(description));
    }
    if let Some(multiplier) = request.multiplier.value() {
        fields.extend(validate_multiplier(*multiplier));
    }
    fields
}

fn validate_name(name: &str) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if name.is_empty() {
        fields.insert(
            "/name".to_owned(),
            FieldIssue::new("required", "must not be empty"),
        );
    } else if name.len() > MAX_NAME_BYTES {
        fields.insert(
            "/name".to_owned(),
            FieldIssue::new("too_long", "is too long"),
        );
    }
    fields
}

fn validate_description(description: &str) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if description.len() > MAX_DESCRIPTION_BYTES {
        fields.insert(
            "/description".to_owned(),
            FieldIssue::new("too_long", "is too long"),
        );
    }
    fields
}

fn validate_multiplier(value: f64) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if let Err(message) = multiplier_to_micros(value) {
        fields.insert(
            "/multiplier".to_owned(),
            FieldIssue::new("invalid", message),
        );
    }
    fields
}

fn request_is_empty(request: &PatchGroup) -> bool {
    request.name.is_missing()
        && request.description.is_missing()
        && request.enabled.is_missing()
        && request.multiplier.is_missing()
}

fn default_multiplier() -> f64 {
    1.0
}

#[cfg(test)]
mod tests {
    use super::multiplier_to_micros;

    #[test]
    fn multiplier_accepts_fixed_point_boundaries() {
        assert_eq!(multiplier_to_micros(0.0), Ok(0));
        assert_eq!(multiplier_to_micros(1.0), Ok(1_000_000));
        assert_eq!(multiplier_to_micros(0.123456), Ok(123_456));
        assert_eq!(multiplier_to_micros(1000.0), Ok(1_000_000_000));
    }

    #[test]
    fn multiplier_rejects_out_of_range_and_excess_precision() {
        assert!(multiplier_to_micros(-0.000001).is_err());
        assert!(multiplier_to_micros(1000.000001).is_err());
        assert!(multiplier_to_micros(0.1234567).is_err());
        assert!(multiplier_to_micros(f64::NAN).is_err());
        assert!(multiplier_to_micros(f64::INFINITY).is_err());
    }
}

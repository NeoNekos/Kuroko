use std::collections::BTreeSet;

use axum::{
    extract::{Extension, Json, Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};

use crate::{
    api::{
        FieldIssues, MAX_NAME_BYTES, OptionalField,
        auth::{new_access_secret, now_ms},
        default_enabled, json_rejection, reject_null, require_positive_id,
        session::Authenticated,
        validation,
    },
    error::{ApiError, FieldIssue, RequestId},
    state::AppState,
    store::access_keys::{self, AccessKeyChanges, AccessKeyRow, AccessKeyWriteError, NewAccessKey},
};

const MAX_MODEL_ID_BYTES: usize = 256;
const MAX_ALLOWED_MODELS: usize = 256;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CreateAccessKey {
    name: String,
    group_id: i64,
    #[serde(default = "default_enabled")]
    enabled: bool,
    #[serde(default)]
    allowed_models: Vec<String>,
    #[serde(default)]
    cost_limit_units: Option<i64>,
    #[serde(default)]
    max_concurrency: Option<i64>,
    #[serde(default)]
    expires_at_ms: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PatchAccessKey {
    #[serde(default)]
    name: OptionalField<String>,
    #[serde(default)]
    group_id: OptionalField<i64>,
    #[serde(default)]
    enabled: OptionalField<bool>,
    #[serde(default)]
    allowed_models: OptionalField<Vec<String>>,
    #[serde(default)]
    cost_limit_units: OptionalField<i64>,
    #[serde(default)]
    max_concurrency: OptionalField<i64>,
    #[serde(default)]
    expires_at_ms: OptionalField<i64>,
}

#[derive(Debug, Serialize)]
pub(crate) struct AccessKeyResponse {
    id: i64,
    name: String,
    secret: String,
    group_id: i64,
    enabled: bool,
    allowed_models: Vec<String>,
    lifetime_cost_units: i64,
    cost_limit_units: Option<i64>,
    max_concurrency: Option<i64>,
    expires_at_ms: Option<i64>,
    last_used_at_ms: Option<i64>,
    created_at_ms: i64,
    updated_at_ms: i64,
}

#[derive(Serialize)]
pub(crate) struct AccessKeyCollection {
    items: Vec<AccessKeyResponse>,
}

pub(crate) async fn list(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
) -> Response {
    let rows =
        match access_keys::list_for_owner(&state.stores.control, authenticated.actor.id).await {
            Ok(rows) => rows,
            Err(error) => return ApiError::database(error, request_id).into_response(),
        };
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        match response_for(&state, row, request_id).await {
            Ok(response) => items.push(response),
            Err(error) => return error.into_response(),
        }
    }
    Json(AccessKeyCollection { items }).into_response()
}

pub(crate) async fn get(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
) -> Response {
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    match access_keys::get_for_owner(&state.stores.control, id, authenticated.actor.id).await {
        Ok(Some(row)) => match response_for(&state, row, request_id).await {
            Ok(response) => Json(response).into_response(),
            Err(error) => error.into_response(),
        },
        Ok(None) => ApiError::not_found(request_id).into_response(),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

pub(crate) async fn create(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    payload: Result<Json<CreateAccessKey>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let Json(mut request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => return json_rejection(rejection, request_id),
    };
    request.name = request.name.trim().to_owned();
    request.allowed_models = normalize_models(&request.allowed_models);
    let mut fields = validate_name(&request.name);
    fields.extend(validate_group_id(request.group_id));
    fields.extend(validate_allowed_models(&request.allowed_models));
    fields.extend(validate_limits(
        request.cost_limit_units,
        request.max_concurrency,
        request.expires_at_ms,
    ));
    if !fields.is_empty() {
        return validation(request_id, fields);
    }
    let secret = match new_access_secret() {
        Ok(secret) => secret,
        Err(error) => {
            tracing::error!(%error, "access key secret generation failed");
            return ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal_error",
                "an internal error occurred",
                request_id,
            )
            .into_response();
        }
    };
    match access_keys::create(
        &state.stores.control,
        NewAccessKey {
            user_id: authenticated.actor.id,
            secret: &secret,
            group_id: request.group_id,
            name: &request.name,
            enabled: request.enabled,
            cost_limit_units: request.cost_limit_units,
            max_concurrency: request.max_concurrency,
            expires_at_ms: request.expires_at_ms,
            allowed_models: &request.allowed_models,
        },
        now_ms(),
    )
    .await
    {
        Ok(row) => match response_for(&state, row, request_id).await {
            Ok(response) => (StatusCode::CREATED, Json(response)).into_response(),
            Err(error) => error.into_response(),
        },
        Err(error) => write_error(error, request_id),
    }
}

pub(crate) async fn patch(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
    payload: Result<Json<PatchAccessKey>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    let Json(request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => return json_rejection(rejection, request_id),
    };
    let name = request.name.value().map(|name| name.trim().to_owned());
    let allowed_models = request
        .allowed_models
        .value()
        .map(|models| normalize_models(models));
    let fields = validate_patch_shape(&request, name.as_deref(), allowed_models.as_deref());
    if !fields.is_empty() {
        return validation(request_id, fields);
    }
    match access_keys::update(
        &state.stores.control,
        id,
        authenticated.actor.id,
        AccessKeyChanges {
            group_id: request.group_id.into_value(),
            name: name.as_deref(),
            enabled: request.enabled.into_value(),
            cost_limit_units: request.cost_limit_units.into_nullable(),
            max_concurrency: request.max_concurrency.into_nullable(),
            expires_at_ms: request.expires_at_ms.into_nullable(),
            allowed_models: allowed_models.as_deref(),
        },
        now_ms(),
    )
    .await
    {
        Ok(Some(row)) => match response_for(&state, row, request_id).await {
            Ok(response) => Json(response).into_response(),
            Err(error) => error.into_response(),
        },
        Ok(None) => ApiError::not_found(request_id).into_response(),
        Err(error) => write_error(error, request_id),
    }
}

pub(crate) async fn delete(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
) -> Response {
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    match access_keys::soft_delete(&state.stores.control, id, authenticated.actor.id, now_ms())
        .await
    {
        Ok(true) => StatusCode::NO_CONTENT.into_response(),
        Ok(false) => ApiError::not_found(request_id).into_response(),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

async fn response_for(
    state: &AppState,
    row: AccessKeyRow,
    request_id: RequestId,
) -> Result<AccessKeyResponse, ApiError> {
    let allowed_models = access_keys::allowed_models(&state.stores.control, row.id)
        .await
        .map_err(|error| ApiError::database(error, request_id))?;
    Ok(AccessKeyResponse {
        id: row.id,
        name: row.name,
        secret: row.secret,
        group_id: row.group_id,
        enabled: row.enabled,
        allowed_models,
        lifetime_cost_units: row.lifetime_cost_units,
        cost_limit_units: row.cost_limit_units,
        max_concurrency: row.max_concurrency,
        expires_at_ms: row.expires_at_ms,
        last_used_at_ms: row.last_used_at_ms,
        created_at_ms: row.created_at_ms,
        updated_at_ms: row.updated_at_ms,
    })
}

/// Trimming before validation and storage keeps the duplicate check and the
/// later request-time comparison working on the same canonical strings.
fn normalize_models(models: &[String]) -> Vec<String> {
    models.iter().map(|model| model.trim().to_owned()).collect()
}

fn validate_patch_shape(
    request: &PatchAccessKey,
    name: Option<&str>,
    allowed_models: Option<&[String]>,
) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if request_is_empty(request) {
        fields.insert(
            "/body".to_owned(),
            FieldIssue::new("required", "must submit at least one field"),
        );
    }
    reject_null(&mut fields, "/name", &request.name);
    reject_null(&mut fields, "/group_id", &request.group_id);
    reject_null(&mut fields, "/enabled", &request.enabled);
    reject_null(&mut fields, "/allowed_models", &request.allowed_models);
    if let Some(name) = name {
        fields.extend(validate_name(name));
    }
    if let Some(group_id) = request.group_id.value() {
        fields.extend(validate_group_id(*group_id));
    }
    if let Some(allowed_models) = allowed_models {
        fields.extend(validate_allowed_models(allowed_models));
    }
    fields.extend(validate_limits(
        request.cost_limit_units.value().copied(),
        request.max_concurrency.value().copied(),
        request.expires_at_ms.value().copied(),
    ));
    fields
}

fn request_is_empty(request: &PatchAccessKey) -> bool {
    request.name.is_missing()
        && request.group_id.is_missing()
        && request.enabled.is_missing()
        && request.allowed_models.is_missing()
        && request.cost_limit_units.is_missing()
        && request.max_concurrency.is_missing()
        && request.expires_at_ms.is_missing()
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

fn validate_group_id(group_id: i64) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if group_id <= 0 {
        fields.insert(
            "/group_id".to_owned(),
            FieldIssue::new("must_be_positive", "must be a positive ID"),
        );
    }
    fields
}

fn validate_allowed_models(models: &[String]) -> FieldIssues {
    let mut fields = FieldIssues::new();
    let unique: BTreeSet<&String> = models.iter().collect();
    if models.len() > MAX_ALLOWED_MODELS {
        fields.insert(
            "/allowed_models".to_owned(),
            FieldIssue::new("too_many_items", "contains too many entries"),
        );
    } else if models
        .iter()
        .any(|model| model.is_empty() || model.len() > MAX_MODEL_ID_BYTES)
    {
        fields.insert(
            "/allowed_models".to_owned(),
            FieldIssue::new("invalid", "contains an empty or overlong model ID"),
        );
    } else if unique.len() != models.len() {
        fields.insert(
            "/allowed_models".to_owned(),
            FieldIssue::new("duplicate_items", "must not contain duplicates"),
        );
    }
    fields
}

fn validate_limits(
    cost_limit_units: Option<i64>,
    max_concurrency: Option<i64>,
    expires_at_ms: Option<i64>,
) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if cost_limit_units.is_some_and(|limit| limit < 0) {
        fields.insert(
            "/cost_limit_units".to_owned(),
            FieldIssue::new("must_be_non_negative", "must not be negative"),
        );
    }
    if max_concurrency.is_some_and(|limit| limit <= 0) {
        fields.insert(
            "/max_concurrency".to_owned(),
            FieldIssue::new("must_be_positive", "must be greater than zero"),
        );
    }
    if expires_at_ms.is_some_and(|expiry| expiry < 0) {
        fields.insert(
            "/expires_at_ms".to_owned(),
            FieldIssue::new("must_be_non_negative", "must not be negative"),
        );
    }
    fields
}

fn write_error(error: AccessKeyWriteError, request_id: RequestId) -> Response {
    match error {
        AccessKeyWriteError::GroupNotGranted => {
            let mut fields = FieldIssues::new();
            fields.insert(
                "/group_id".to_owned(),
                FieldIssue::new(
                    "references_missing_resources",
                    "is not an available group for this owner",
                ),
            );
            validation(request_id, fields)
        }
        AccessKeyWriteError::Database(error) => {
            ApiError::database(error, request_id).into_response()
        }
    }
}

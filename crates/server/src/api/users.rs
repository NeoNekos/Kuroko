use std::{collections::BTreeSet, str::FromStr};

use axum::{
    extract::{Extension, Json, Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{
    api::{
        FieldIssues, MAX_PASSWORD_BYTES, MAX_USERNAME_BYTES, MIN_PASSWORD_BYTES, OptionalField,
        auth::{CryptoError, Role, hash_password, now_ms},
        default_enabled, forbidden_error, json_rejection, reject_null, require_positive_id,
        session::Authenticated,
        validation,
    },
    error::{ApiError, FieldIssue, RequestId},
    state::AppState,
    store::users::{self, StoredUser, UserChanges, UserWriteError},
};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CreateUser {
    username: String,
    password: String,
    role: Role,
    #[serde(default = "default_enabled")]
    enabled: bool,
    #[serde(default)]
    group_ids: Vec<i64>,
    #[serde(default)]
    cost_limit_units: Option<i64>,
    #[serde(default)]
    max_concurrency: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PatchUser {
    #[serde(default)]
    username: OptionalField<String>,
    #[serde(default)]
    password: OptionalField<String>,
    #[serde(default)]
    role: OptionalField<Role>,
    #[serde(default)]
    enabled: OptionalField<bool>,
    #[serde(default)]
    group_ids: OptionalField<Vec<i64>>,
    #[serde(default)]
    cost_limit_units: OptionalField<i64>,
    #[serde(default)]
    max_concurrency: OptionalField<i64>,
}

#[derive(Debug, Serialize)]
pub(crate) struct UserResponse {
    id: i64,
    username: String,
    role: Role,
    enabled: bool,
    group_ids: Vec<i64>,
    lifetime_cost_units: i64,
    cost_limit_units: Option<i64>,
    max_concurrency: Option<i64>,
    created_at_ms: i64,
    updated_at_ms: i64,
    last_seen_at_ms: Option<i64>,
}

#[derive(Serialize)]
pub(crate) struct UserCollection {
    items: Vec<UserResponse>,
}

pub(crate) async fn list(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
) -> Response {
    if !authenticated.actor.role.can_manage_users() {
        return forbidden_error(request_id).into_response();
    }
    let users = match users::list_active(&state.stores.control).await {
        Ok(users) => users,
        Err(error) => return ApiError::database(error, request_id).into_response(),
    };
    let mut items = Vec::with_capacity(users.len());
    for user in users {
        match response_for(&state, user, request_id).await {
            Ok(response) => items.push(response),
            Err(error) => return error.into_response(),
        }
    }
    Json(UserCollection { items }).into_response()
}

pub(crate) async fn get(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
) -> Response {
    if !authenticated.actor.role.can_manage_users() {
        return forbidden_error(request_id).into_response();
    }
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    match users::get_active(&state.stores.control, id).await {
        Ok(Some(user)) => match response_for(&state, user, request_id).await {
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
    payload: Result<Json<CreateUser>, axum::extract::rejection::JsonRejection>,
) -> Response {
    if !authenticated.actor.role.can_manage_users() {
        return forbidden_error(request_id).into_response();
    }
    let Json(mut request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => return json_rejection(rejection, request_id),
    };
    request.username = request.username.trim().to_owned();
    let fields = validate_create(&request);
    if !fields.is_empty() {
        return validation(request_id, fields);
    }
    if request.role == Role::Root {
        return root_conflict(request_id);
    }
    let password_hash = match hash_password(request.password, &state.password_limiter).await {
        Ok(hash) => hash,
        Err(error) => return crypto_error(error, request_id),
    };
    match users::create(
        &state.stores.control,
        &request.username,
        &password_hash,
        request.role.as_str(),
        request.enabled,
        request.cost_limit_units,
        request.max_concurrency,
        &request.group_ids,
        now_ms(),
    )
    .await
    {
        Ok(user) => match response_for(&state, user, request_id).await {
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
    payload: Result<Json<PatchUser>, axum::extract::rejection::JsonRejection>,
) -> Response {
    if !authenticated.actor.role.can_manage_users() {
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
    let username = request
        .username
        .into_value()
        .map(|username| username.trim().to_owned());
    let password_hash = match request.password.into_value() {
        Some(password) => match hash_password(password, &state.password_limiter).await {
            Ok(hash) => Some(hash),
            Err(error) => return crypto_error(error, request_id),
        },
        None => None,
    };
    let role = request.role.into_value();
    let enabled = request.enabled.into_value();
    let group_ids = request.group_ids.into_value();
    let cost_limit_units = request.cost_limit_units.into_nullable();
    let max_concurrency = request.max_concurrency.into_nullable();

    match users::update(
        &state.stores.control,
        id,
        UserChanges {
            username: username.as_deref(),
            password_hash: password_hash.as_deref(),
            role: role.map(Role::as_str),
            enabled,
            cost_limit_units,
            max_concurrency,
            group_ids: group_ids.as_deref(),
        },
        now_ms(),
    )
    .await
    {
        Ok(Some(user)) => match response_for(&state, user, request_id).await {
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
    if !authenticated.actor.role.can_manage_users() {
        return forbidden_error(request_id).into_response();
    }
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    match users::soft_delete(&state.stores.control, id, now_ms()).await {
        Ok(true) => StatusCode::NO_CONTENT.into_response(),
        Ok(false) => ApiError::not_found(request_id).into_response(),
        Err(error) => write_error(error, request_id),
    }
}

async fn response_for(
    state: &AppState,
    user: StoredUser,
    request_id: RequestId,
) -> Result<UserResponse, ApiError> {
    let group_ids = users::active_group_ids(&state.stores.control, user.id)
        .await
        .map_err(|error| ApiError::database(error, request_id))?;
    let role = Role::from_str(&user.role).map_err(|()| {
        ApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            "an internal error occurred",
            request_id,
        )
    })?;
    Ok(UserResponse {
        id: user.id,
        username: user.username,
        role,
        enabled: user.enabled,
        group_ids,
        lifetime_cost_units: user.lifetime_cost_units,
        cost_limit_units: user.cost_limit_units,
        max_concurrency: user.max_concurrency,
        created_at_ms: user.created_at_ms,
        updated_at_ms: user.updated_at_ms,
        last_seen_at_ms: user.last_seen_at_ms,
    })
}

fn validate_create(request: &CreateUser) -> FieldIssues {
    validate_values(
        &request.username,
        Some(&request.password),
        &request.group_ids,
        request.cost_limit_units,
        request.max_concurrency,
    )
}

fn validate_patch_shape(request: &PatchUser) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if request_is_empty(request) {
        fields.insert(
            "/body".to_owned(),
            FieldIssue::new("required", "must submit at least one field"),
        );
    }
    reject_null(&mut fields, "/username", &request.username);
    reject_null(&mut fields, "/password", &request.password);
    reject_null(&mut fields, "/role", &request.role);
    reject_null(&mut fields, "/enabled", &request.enabled);
    reject_null(&mut fields, "/group_ids", &request.group_ids);
    if let Some(username) = request.username.value() {
        merge(&mut fields, validate_username(username.trim()));
    }
    if let Some(password) = request.password.value() {
        merge(&mut fields, validate_password(password));
    }
    if let Some(group_ids) = request.group_ids.value() {
        merge(&mut fields, validate_group_ids(group_ids));
    }
    if let Some(limit) = request.cost_limit_units.value()
        && *limit < 0
    {
        fields.insert(
            "/cost_limit_units".to_owned(),
            FieldIssue::new("must_be_non_negative", "must not be negative"),
        );
    }
    merge(
        &mut fields,
        validate_max_concurrency(request.max_concurrency.value().copied()),
    );
    fields
}

fn validate_values(
    username: &str,
    password: Option<&str>,
    group_ids: &[i64],
    cost_limit_units: Option<i64>,
    max_concurrency: Option<i64>,
) -> FieldIssues {
    let mut fields = validate_username(username);
    if let Some(password) = password {
        merge(&mut fields, validate_password(password));
    }
    merge(&mut fields, validate_group_ids(group_ids));
    if cost_limit_units.is_some_and(|limit| limit < 0) {
        fields.insert(
            "/cost_limit_units".to_owned(),
            FieldIssue::new("must_be_non_negative", "must not be negative"),
        );
    }
    merge(&mut fields, validate_max_concurrency(max_concurrency));
    fields
}

fn validate_max_concurrency(max_concurrency: Option<i64>) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if max_concurrency.is_some_and(|limit| limit <= 0) {
        fields.insert(
            "/max_concurrency".to_owned(),
            FieldIssue::new("must_be_positive", "must be greater than zero"),
        );
    }
    fields
}

fn validate_username(username: &str) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if username.is_empty() {
        fields.insert(
            "/username".to_owned(),
            FieldIssue::new("required", "must not be empty"),
        );
    } else if username.len() > MAX_USERNAME_BYTES {
        fields.insert(
            "/username".to_owned(),
            FieldIssue::new("too_long", "is too long"),
        );
    }
    fields
}

fn validate_password(password: &str) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if password.len() < MIN_PASSWORD_BYTES {
        fields.insert(
            "/password".to_owned(),
            FieldIssue::new("too_short", "is too short"),
        );
    } else if password.len() > MAX_PASSWORD_BYTES {
        fields.insert(
            "/password".to_owned(),
            FieldIssue::new("too_long", "is too long"),
        );
    }
    fields
}

fn validate_group_ids(group_ids: &[i64]) -> FieldIssues {
    let mut fields = FieldIssues::new();
    let unique: BTreeSet<i64> = group_ids.iter().copied().collect();
    if group_ids.iter().any(|id| *id <= 0) {
        fields.insert(
            "/group_ids".to_owned(),
            FieldIssue::new("must_be_positive", "must contain positive IDs"),
        );
    } else if unique.len() != group_ids.len() {
        fields.insert(
            "/group_ids".to_owned(),
            FieldIssue::new("duplicate_items", "must not contain duplicates"),
        );
    }
    fields
}

fn merge(target: &mut FieldIssues, source: FieldIssues) {
    target.extend(source);
}

fn request_is_empty(request: &PatchUser) -> bool {
    request.username.is_missing()
        && request.password.is_missing()
        && request.role.is_missing()
        && request.enabled.is_missing()
        && request.group_ids.is_missing()
        && request.cost_limit_units.is_missing()
        && request.max_concurrency.is_missing()
}

fn write_error(error: UserWriteError, request_id: RequestId) -> Response {
    match error {
        UserWriteError::MissingGroups(missing) => {
            let mut fields = FieldIssues::new();
            fields.insert(
                "/group_ids".to_owned(),
                FieldIssue::new("references_missing_resources", "contains missing group IDs")
                    .with_meta(json!({ "ids": missing })),
            );
            validation(request_id, fields)
        }
        UserWriteError::RootInvariant => root_conflict(request_id),
        UserWriteError::Database(error)
            if error
                .as_database_error()
                .is_some_and(|database_error| database_error.is_unique_violation()) =>
        {
            let mut fields = FieldIssues::new();
            fields.insert(
                "/username".to_owned(),
                FieldIssue::new("conflict", "is already in use"),
            );
            ApiError::new(
                StatusCode::CONFLICT,
                "username_conflict",
                "an active user already uses this username",
                request_id,
            )
            .with_fields(fields)
            .into_response()
        }
        UserWriteError::Database(error) => ApiError::database(error, request_id).into_response(),
    }
}

fn root_conflict(request_id: RequestId) -> Response {
    ApiError::new(
        StatusCode::CONFLICT,
        "root_invariant",
        "the unique Root user cannot be created, deleted, disabled, or downgraded",
        request_id,
    )
    .into_response()
}

fn crypto_error(error: CryptoError, request_id: RequestId) -> Response {
    match error {
        CryptoError::Busy => ApiError::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "password_service_busy",
            "the password service is temporarily busy",
            request_id,
        )
        .into_response(),
        error => {
            tracing::error!(%error, "password hashing failed");
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal_error",
                "an internal error occurred",
                request_id,
            )
            .into_response()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{OptionalField, PatchUser};

    #[test]
    fn patch_distinguishes_missing_and_null_cost_limits() {
        let missing: PatchUser = serde_json::from_str("{}").unwrap();
        assert!(matches!(missing.cost_limit_units, OptionalField::Missing));

        let null: PatchUser = serde_json::from_str(r#"{"cost_limit_units":null}"#).unwrap();
        assert!(matches!(null.cost_limit_units, OptionalField::Null));
    }
}

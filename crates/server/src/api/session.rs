use std::str::FromStr;

use axum::{
    extract::{Extension, FromRequestParts, Json, State},
    http::{HeaderValue, StatusCode, header, request::Parts},
    response::{IntoResponse, Response},
};
use cookie::{Cookie, SameSite};
use serde::{Deserialize, Serialize};
use subtle::ConstantTimeEq;

use crate::{
    api::{
        FieldIssues, MAX_PASSWORD_BYTES, MAX_USERNAME_BYTES, MIN_PASSWORD_BYTES, OptionalField,
        auth::{
            Actor, CryptoError, Role, hash_password, new_token, now_ms, token_digest,
            verify_password,
        },
        json_rejection, validation_error,
    },
    error::{ApiError, FieldIssue, RequestId},
    state::AppState,
    store::{sessions, users::StoredUser},
};

const IDLE_TIMEOUT_MS: i64 = 30 * 24 * 60 * 60 * 1_000;
const ABSOLUTE_TIMEOUT_MS: i64 = 365 * 24 * 60 * 60 * 1_000;
const RENEWAL_CADENCE_MS: i64 = 5 * 60 * 1_000;
// This fixed public hash keeps missing-user logins on the same bounded workload path.
const DUMMY_PASSWORD_HASH: &str = "$argon2id$v=19$m=19456,t=2,p=1$Dk4aybqYzbzJT87mFa7VHQ$i14FBnCP0gTKOhgsNcj1EldFkbg29AQu2PHdhZV0Qlo";

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SessionRequest {
    username: String,
    password: String,
    #[serde(default)]
    bootstrap_token: OptionalField<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct Authenticated {
    pub actor: Actor,
}

impl FromRequestParts<AppState> for Authenticated {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let request_id = request_id(parts);
        authenticate(parts, state, request_id).await
    }
}

pub(crate) async fn get(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    parts: Parts,
) -> Response {
    let Some(token) = session_token(&parts) else {
        return unauthenticated_response(
            &state,
            request_id,
            "session_required",
            "an authenticated session is required",
        )
        .await;
    };
    let digest = token_digest(&token);
    match sessions::authenticate(
        &state.stores.control,
        &digest,
        now_ms(),
        IDLE_TIMEOUT_MS,
        RENEWAL_CADENCE_MS,
    )
    .await
    {
        Ok(Some(session)) => session_response(
            StatusCode::OK,
            actor_from_session(&session).expect("database role must be valid"),
            session,
            None,
            state.secure_cookies,
        ),
        Ok(None) => {
            unauthenticated_response(
                &state,
                request_id,
                "session_invalid",
                "the session is invalid or expired",
            )
            .await
        }
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

pub(crate) async fn post(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    payload: Result<Json<SessionRequest>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let Json(mut request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => return json_rejection(rejection, request_id),
    };
    request.username = request.username.trim().to_owned();
    if let Err(fields) = validate_request(&request) {
        return ApiError::new(
            StatusCode::BAD_REQUEST,
            "validation_failed",
            "request validation failed",
            request_id,
        )
        .with_fields(fields)
        .into_response();
    }
    if matches!(request.bootstrap_token, OptionalField::Null) {
        return validation_error(
            request_id,
            "/bootstrap_token",
            "invalid",
            "must be omitted or a string",
        );
    }

    let status = match sessions::bootstrap_status(&state.stores.control).await {
        Ok(status) => status,
        Err(error) => return ApiError::database(error, request_id).into_response(),
    };
    match (&status, request.bootstrap_token.clone()) {
        (sessions::BootstrapStatus::Pending(stored), OptionalField::Value(token)) => {
            bootstrap(&state, request_id, request, stored, token).await
        }
        (sessions::BootstrapStatus::Pending(_), OptionalField::Missing) => ApiError::new(
            StatusCode::UNAUTHORIZED,
            "setup_required",
            "bootstrap is required before login",
            request_id,
        )
        .setup_response(true),
        (sessions::BootstrapStatus::Complete, OptionalField::Value(_)) => ApiError::new(
            StatusCode::CONFLICT,
            "setup_complete",
            "initialization has already completed",
            request_id,
        )
        .into_response(),
        (sessions::BootstrapStatus::Complete, OptionalField::Missing) => {
            login(&state, request_id, request).await
        }
        (_, OptionalField::Null) => unreachable!(),
    }
}

pub(crate) async fn delete(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    parts: Parts,
) -> Response {
    if let Some(token) = session_token(&parts)
        && let Err(error) =
            sessions::delete_session(&state.stores.control, &token_digest(&token)).await
    {
        return ApiError::database(error, request_id).into_response();
    }
    let mut response = StatusCode::NO_CONTENT.into_response();
    response.headers_mut().insert(
        header::SET_COOKIE,
        cookie_header("", true, state.secure_cookies),
    );
    response
}

async fn bootstrap(
    state: &AppState,
    request_id: RequestId,
    request: SessionRequest,
    stored_digest: &[u8],
    token: String,
) -> Response {
    let digest = token_digest(&token);
    if token.len() > 256
        || stored_digest.len() != digest.len()
        || !bool::from(stored_digest.ct_eq(digest.as_slice()))
    {
        return invalid_credentials(request_id, true);
    }
    let _guard = state.bootstrap_lock.lock().await;
    let password_hash = match hash_password(request.password, &state.password_limiter).await {
        Ok(hash) => hash,
        Err(error) => return crypto_error(error, request_id),
    };
    let (session_token, session_digest) = match new_token() {
        Ok(token) => token,
        Err(error) => return crypto_error(error, request_id),
    };
    let now = now_ms();
    match sessions::create_root_and_session(
        &state.stores.control,
        &token_digest(&token),
        &request.username,
        &password_hash,
        &session_digest,
        now,
        now.saturating_add(IDLE_TIMEOUT_MS),
        now.saturating_add(ABSOLUTE_TIMEOUT_MS),
    )
    .await
    {
        Ok(user) => session_response(
            StatusCode::CREATED,
            actor_from_user(&user).expect("bootstrap creates a valid root"),
            sessions::SessionRecord {
                user_id: user.id,
                username: user.username,
                role: "root".to_owned(),
                enabled: true,
                created_at_ms: now,
                last_seen_at_ms: now,
                idle_expires_at_ms: now.saturating_add(IDLE_TIMEOUT_MS),
                absolute_expires_at_ms: now.saturating_add(ABSOLUTE_TIMEOUT_MS),
            },
            Some(session_token),
            state.secure_cookies,
        ),
        Err(sessions::BootstrapCommitError::Complete) => ApiError::new(
            StatusCode::CONFLICT,
            "setup_complete",
            "initialization has already completed",
            request_id,
        )
        .into_response(),
        Err(sessions::BootstrapCommitError::InvalidToken) => invalid_credentials(request_id, true),
        Err(sessions::BootstrapCommitError::Database(error)) => {
            ApiError::database(error, request_id).into_response()
        }
    }
}

async fn login(state: &AppState, request_id: RequestId, request: SessionRequest) -> Response {
    let user = match crate::store::users::find_active_by_username(
        &state.stores.control,
        &request.username,
    )
    .await
    {
        Ok(user) => user,
        Err(error) => return ApiError::database(error, request_id).into_response(),
    };
    let password_hash = user
        .as_ref()
        .and_then(|user| user.password_hash.as_deref())
        .unwrap_or(DUMMY_PASSWORD_HASH)
        .to_owned();
    let valid =
        match verify_password(request.password, password_hash, &state.password_limiter).await {
            Ok(valid) => valid,
            Err(error) => return crypto_error(error, request_id),
        };
    let Some(user) = user.filter(|user| user.enabled && valid) else {
        return invalid_credentials(request_id, false);
    };
    let (token, digest) = match new_token() {
        Ok(token) => token,
        Err(error) => return crypto_error(error, request_id),
    };
    let now = now_ms();
    if let Err(error) = sessions::create_session(
        &state.stores.control,
        &digest,
        user.id,
        now,
        now.saturating_add(IDLE_TIMEOUT_MS),
        now.saturating_add(ABSOLUTE_TIMEOUT_MS),
    )
    .await
    {
        return ApiError::database(error, request_id).into_response();
    }
    session_response(
        StatusCode::OK,
        actor_from_user(&user).expect("database role must be valid"),
        sessions::SessionRecord {
            user_id: user.id,
            username: user.username,
            role: user.role,
            enabled: user.enabled,
            created_at_ms: now,
            last_seen_at_ms: now,
            idle_expires_at_ms: now.saturating_add(IDLE_TIMEOUT_MS),
            absolute_expires_at_ms: now.saturating_add(ABSOLUTE_TIMEOUT_MS),
        },
        Some(token),
        state.secure_cookies,
    )
}

async fn authenticate(
    parts: &Parts,
    state: &AppState,
    request_id: RequestId,
) -> Result<Authenticated, ApiError> {
    let Some(token) = session_token(parts) else {
        return Err(ApiError::new(
            StatusCode::UNAUTHORIZED,
            "session_required",
            "an authenticated session is required",
            request_id,
        ));
    };
    let session = sessions::authenticate(
        &state.stores.control,
        &token_digest(&token),
        now_ms(),
        IDLE_TIMEOUT_MS,
        RENEWAL_CADENCE_MS,
    )
    .await
    .map_err(|error| ApiError::database(error, request_id))?
    .ok_or_else(|| {
        ApiError::new(
            StatusCode::UNAUTHORIZED,
            "session_invalid",
            "the session is invalid or expired",
            request_id,
        )
    })?;
    let actor = actor_from_session(&session).ok_or_else(|| {
        ApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal_error",
            "an internal error occurred",
            request_id,
        )
    })?;
    Ok(Authenticated { actor })
}

fn actor_from_user(user: &StoredUser) -> Result<Actor, ()> {
    Ok(Actor {
        id: user.id,
        username: user.username.clone(),
        role: Role::from_str(&user.role).map_err(|_| ())?,
    })
}

fn actor_from_session(session: &sessions::SessionRecord) -> Option<Actor> {
    Some(Actor {
        id: session.user_id,
        username: session.username.clone(),
        role: Role::from_str(&session.role).ok()?,
    })
}

#[derive(Serialize)]
struct SessionResponse {
    user: Actor,
    created_at_ms: i64,
    last_seen_at_ms: i64,
    idle_expires_at_ms: i64,
    absolute_expires_at_ms: i64,
}

fn session_response(
    status: StatusCode,
    actor: Actor,
    session: sessions::SessionRecord,
    token: Option<String>,
    secure: bool,
) -> Response {
    let body = SessionResponse {
        user: actor,
        created_at_ms: session.created_at_ms,
        last_seen_at_ms: session.last_seen_at_ms,
        idle_expires_at_ms: session.idle_expires_at_ms,
        absolute_expires_at_ms: session.absolute_expires_at_ms,
    };
    let mut response = (status, axum::Json(body)).into_response();
    if let Some(token) = token {
        response
            .headers_mut()
            .insert(header::SET_COOKIE, cookie_header(&token, false, secure));
    }
    response
}

fn cookie_header(token: &str, removal: bool, secure: bool) -> HeaderValue {
    let mut cookie = Cookie::build(("kuroko_session", token.to_owned()))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(secure)
        .build();
    if removal {
        cookie.make_removal();
    }
    HeaderValue::from_str(&cookie.to_string()).expect("session cookie is a valid header")
}

fn session_token(parts: &Parts) -> Option<String> {
    let value = parts.headers.get(header::COOKIE)?.to_str().ok()?;
    value.split(';').find_map(|part| {
        let (name, value) = part.trim().split_once('=')?;
        (name == "kuroko_session" && !value.is_empty()).then(|| value.to_owned())
    })
}

fn request_id(parts: &Parts) -> RequestId {
    parts
        .extensions
        .get::<RequestId>()
        .copied()
        .unwrap_or_default()
}

async fn root_exists(state: &AppState) -> Result<bool, sqlx::Error> {
    crate::store::users::root_exists(&state.stores.control).await
}

async fn unauthenticated_response(
    state: &AppState,
    request_id: RequestId,
    code: &'static str,
    message: &'static str,
) -> Response {
    match root_exists(state).await {
        Ok(root_exists) => ApiError::new(StatusCode::UNAUTHORIZED, code, message, request_id)
            .setup_response(!root_exists),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

fn validate_request(request: &SessionRequest) -> Result<(), FieldIssues> {
    let mut fields = FieldIssues::new();
    if request.username.trim().is_empty() {
        fields.insert(
            "/username".to_owned(),
            FieldIssue::new("required", "must not be empty"),
        );
    } else if request.username.len() > MAX_USERNAME_BYTES {
        fields.insert(
            "/username".to_owned(),
            FieldIssue::new("too_long", "is too long"),
        );
    }
    if request.password.len() < MIN_PASSWORD_BYTES {
        fields.insert(
            "/password".to_owned(),
            FieldIssue::new("too_short", "is too short"),
        );
    } else if request.password.len() > MAX_PASSWORD_BYTES {
        fields.insert(
            "/password".to_owned(),
            FieldIssue::new("too_long", "is too long"),
        );
    }
    if let OptionalField::Value(token) = &request.bootstrap_token
        && (token.is_empty() || token.len() > 256)
    {
        fields.insert(
            "/bootstrap_token".to_owned(),
            FieldIssue::new("invalid", "has an invalid length"),
        );
    }
    if fields.is_empty() {
        Ok(())
    } else {
        Err(fields)
    }
}

fn invalid_credentials(request_id: RequestId, setup_required: bool) -> Response {
    ApiError::new(
        StatusCode::UNAUTHORIZED,
        "invalid_credentials",
        "username or password is invalid",
        request_id,
    )
    .setup_response(setup_required)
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
            tracing::error!(%error, "authentication crypto operation failed");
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
    use std::sync::Arc;

    use axum::{body::to_bytes, http::StatusCode};
    use serde_json::Value;
    use tempfile::TempDir;
    use tokio::sync::Semaphore;

    use crate::{
        api::auth::verify_password,
        state::AppState,
        store::{Stores, users},
    };

    use super::{DUMMY_PASSWORD_HASH, OptionalField, RequestId, SessionRequest, login};

    const VALID_PASSWORD_HASH: &str = "$argon2id$v=19$m=19456,t=2,p=1$Dk4aybqYzbzJT87mFa7VHQ$i14FBnCP0gTKOhgsNcj1EldFkbg29AQu2PHdhZV0Qlo";

    #[tokio::test]
    async fn saturated_password_limiter_rejects_known_and_unknown_users_as_busy() {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        users::create(
            &stores.control,
            "member",
            VALID_PASSWORD_HASH,
            "user",
            true,
            None,
            None,
            &[],
            100,
        )
        .await
        .unwrap();
        let mut state = AppState::new(stores, false);
        state.password_limiter = Arc::new(Semaphore::new(0));

        for username in ["member", "missing"] {
            let response = login(
                &state,
                RequestId::default(),
                SessionRequest {
                    username: username.to_owned(),
                    password: "incorrect password".to_owned(),
                    bootstrap_token: OptionalField::Missing,
                },
            )
            .await;

            assert_eq!(
                response.status(),
                StatusCode::SERVICE_UNAVAILABLE,
                "{username} must use the bounded password verifier"
            );
            let body = to_bytes(response.into_body(), 1024).await.unwrap();
            let body: Value = serde_json::from_slice(&body).unwrap();
            assert_eq!(body["error"]["code"], "password_service_busy");
        }

        state.stores.close().await;
    }

    #[tokio::test]
    async fn dummy_password_hash_is_a_valid_argon2_fixture() {
        let limiter = Arc::new(Semaphore::new(1));

        let valid = verify_password(
            "kuroko dummy workload".to_owned(),
            DUMMY_PASSWORD_HASH.to_owned(),
            &limiter,
        )
        .await
        .unwrap();

        assert!(valid);
    }
}

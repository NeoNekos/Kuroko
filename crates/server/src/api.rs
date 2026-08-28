use std::collections::BTreeMap;

use axum::{
    Router,
    extract::Extension,
    http::{Request, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
};
use serde::Deserialize;

pub(crate) mod access_keys;
pub(crate) mod auth;
pub(crate) mod groups;
pub(crate) mod models;
pub(crate) mod session;
pub(crate) mod users;

use crate::{
    error::{ApiError, FieldIssue, RequestId},
    state::AppState,
};

pub(crate) type FieldIssues = BTreeMap<String, FieldIssue>;

pub(crate) const MAX_NAME_BYTES: usize = 128;
pub(crate) const MAX_DESCRIPTION_BYTES: usize = 4_096;
pub(crate) const MAX_MODEL_ID_BYTES: usize = 256;
pub(crate) const MAX_USERNAME_BYTES: usize = 64;
pub(crate) const MIN_PASSWORD_BYTES: usize = 8;
pub(crate) const MAX_PASSWORD_BYTES: usize = 1_024;

/// Distinguishes an absent JSON member from an explicit `null`, which PATCH
/// needs in order to tell "leave unchanged" apart from "clear this field".
#[derive(Debug, Clone, Default)]
pub(crate) enum OptionalField<T> {
    #[default]
    Missing,
    Null,
    Value(T),
}

impl<T> OptionalField<T> {
    pub(crate) fn is_missing(&self) -> bool {
        matches!(self, Self::Missing)
    }

    pub(crate) fn is_null(&self) -> bool {
        matches!(self, Self::Null)
    }

    pub(crate) fn value(&self) -> Option<&T> {
        match self {
            Self::Value(value) => Some(value),
            _ => None,
        }
    }

    pub(crate) fn into_value(self) -> Option<T> {
        match self {
            Self::Value(value) => Some(value),
            _ => None,
        }
    }

    /// Collapses the three states for a nullable column: the outer `Option`
    /// means "was submitted", the inner one carries the new value.
    pub(crate) fn into_nullable(self) -> Option<Option<T>> {
        match self {
            Self::Missing => None,
            Self::Null => Some(None),
            Self::Value(value) => Some(Some(value)),
        }
    }
}

impl<'de, T: Deserialize<'de>> Deserialize<'de> for OptionalField<T> {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        struct FieldVisitor<T>(std::marker::PhantomData<T>);
        impl<'de, T: Deserialize<'de>> serde::de::Visitor<'de> for FieldVisitor<T> {
            type Value = OptionalField<T>;

            fn expecting(&self, formatter: &mut std::fmt::Formatter) -> std::fmt::Result {
                formatter.write_str("a nullable JSON value")
            }

            fn visit_none<E>(self) -> Result<Self::Value, E>
            where
                E: serde::de::Error,
            {
                Ok(OptionalField::Null)
            }

            fn visit_some<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
            where
                D: serde::Deserializer<'de>,
            {
                T::deserialize(deserializer).map(OptionalField::Value)
            }
        }

        deserializer.deserialize_option(FieldVisitor(std::marker::PhantomData))
    }
}

pub(crate) fn reject_null<T>(fields: &mut FieldIssues, pointer: &str, field: &OptionalField<T>) {
    if field.is_null() {
        fields.insert(
            pointer.to_owned(),
            FieldIssue::new("invalid", "must not be null"),
        );
    }
}

pub(crate) fn validation(request_id: RequestId, fields: FieldIssues) -> Response {
    ApiError::new(
        StatusCode::BAD_REQUEST,
        "validation_failed",
        "request validation failed",
        request_id,
    )
    .with_fields(fields)
    .into_response()
}

pub(crate) fn validation_error(
    request_id: RequestId,
    pointer: &str,
    code: &str,
    message: &str,
) -> Response {
    let mut fields = FieldIssues::new();
    fields.insert(pointer.to_owned(), FieldIssue::new(code, message));
    validation(request_id, fields)
}

pub(crate) fn forbidden_error(request_id: RequestId) -> ApiError {
    ApiError::new(
        StatusCode::FORBIDDEN,
        "forbidden",
        "the current role cannot perform this operation",
        request_id,
    )
}

pub(crate) fn json_rejection(
    rejection: axum::extract::rejection::JsonRejection,
    request_id: RequestId,
) -> Response {
    let status = match rejection.status() {
        StatusCode::PAYLOAD_TOO_LARGE => StatusCode::PAYLOAD_TOO_LARGE,
        StatusCode::UNSUPPORTED_MEDIA_TYPE => StatusCode::UNSUPPORTED_MEDIA_TYPE,
        _ => StatusCode::BAD_REQUEST,
    };
    ApiError::from_framework_status(status, request_id).into_response()
}

pub(crate) fn default_enabled() -> bool {
    true
}

pub(crate) fn require_positive_id(id: i64, request_id: RequestId) -> Result<i64, ApiError> {
    if id > 0 {
        Ok(id)
    } else {
        Err(ApiError::from_framework_status(
            StatusCode::BAD_REQUEST,
            request_id,
        ))
    }
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/session",
            axum::routing::get(session::get)
                .post(session::post)
                .delete(session::delete),
        )
        .route(
            "/access-keys",
            axum::routing::get(access_keys::list).post(access_keys::create),
        )
        .route(
            "/access-keys/{id}",
            axum::routing::get(access_keys::get)
                .patch(access_keys::patch)
                .delete(access_keys::delete),
        )
        .route(
            "/groups",
            axum::routing::get(groups::list).post(groups::create),
        )
        .route(
            "/groups/{id}",
            axum::routing::get(groups::get)
                .patch(groups::patch)
                .delete(groups::delete),
        )
        .route(
            "/models",
            axum::routing::get(models::list).post(models::create),
        )
        .route(
            "/models/{id}",
            axum::routing::get(models::get)
                .patch(models::patch)
                .delete(models::delete),
        )
        .route(
            "/users",
            axum::routing::get(users::list).post(users::create),
        )
        .route(
            "/users/{id}",
            axum::routing::get(users::get)
                .patch(users::patch)
                .delete(users::delete),
        )
        .fallback(not_found)
        .layer(middleware::from_fn(normalize_framework_errors))
}

async fn not_found(Extension(request_id): Extension<crate::error::RequestId>) -> ApiError {
    ApiError::not_found(request_id)
}

async fn normalize_framework_errors(request: Request<axum::body::Body>, next: Next) -> Response {
    let request_id = request
        .extensions()
        .get::<crate::error::RequestId>()
        .copied()
        .unwrap_or_else(crate::error::RequestId::new);
    let response = next.run(request).await;
    let status = response.status();
    let should_normalize = matches!(
        status,
        StatusCode::BAD_REQUEST
            | StatusCode::NOT_FOUND
            | StatusCode::METHOD_NOT_ALLOWED
            | StatusCode::PAYLOAD_TOO_LARGE
            | StatusCode::UNSUPPORTED_MEDIA_TYPE
    ) && response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_none_or(|value| !value.starts_with("application/json"));

    if !should_normalize {
        return response;
    }

    let allow = response.headers().get(header::ALLOW).cloned();
    let mut normalized = ApiError::from_framework_status(status, request_id).into_response();
    if let Some(allow) = allow {
        normalized.headers_mut().insert(header::ALLOW, allow);
    }
    normalized
}

use std::{borrow::Cow, collections::BTreeMap};

use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Clone, Copy)]
pub struct RequestId(Uuid);

impl RequestId {
    pub fn new() -> Self {
        Self(Uuid::new_v4())
    }
}

impl Default for RequestId {
    fn default() -> Self {
        Self::new()
    }
}

impl std::fmt::Display for RequestId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        self.0.fmt(formatter)
    }
}

#[derive(Debug)]
pub struct ApiError {
    status: StatusCode,
    code: Cow<'static, str>,
    message: Cow<'static, str>,
    request_id: RequestId,
    fields: Option<BTreeMap<String, FieldIssue>>,
}

impl ApiError {
    pub fn new(
        status: StatusCode,
        code: impl Into<Cow<'static, str>>,
        message: impl Into<Cow<'static, str>>,
        request_id: RequestId,
    ) -> Self {
        Self {
            status,
            code: code.into(),
            message: message.into(),
            request_id,
            fields: None,
        }
    }

    pub fn not_found(request_id: RequestId) -> Self {
        Self::new(
            StatusCode::NOT_FOUND,
            "not_found",
            "resource not found",
            request_id,
        )
    }

    pub fn from_framework_status(status: StatusCode, request_id: RequestId) -> Self {
        match status {
            StatusCode::BAD_REQUEST => Self::new(
                status,
                "invalid_request",
                "request could not be parsed",
                request_id,
            ),
            StatusCode::NOT_FOUND => Self::not_found(request_id),
            StatusCode::METHOD_NOT_ALLOWED => Self::new(
                status,
                "method_not_allowed",
                "method not allowed",
                request_id,
            ),
            StatusCode::PAYLOAD_TOO_LARGE => Self::new(
                status,
                "payload_too_large",
                "request body exceeds the allowed size",
                request_id,
            ),
            StatusCode::UNSUPPORTED_MEDIA_TYPE => Self::new(
                status,
                "unsupported_media_type",
                "application/json content type is required",
                request_id,
            ),
            _ => Self::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal_error",
                "an internal error occurred",
                request_id,
            ),
        }
    }

    pub fn with_fields(mut self, fields: BTreeMap<String, FieldIssue>) -> Self {
        if !fields.is_empty() {
            self.fields = Some(fields);
        }
        self
    }

    pub fn database(error: sqlx::Error, request_id: RequestId) -> Self {
        let busy = matches!(error, sqlx::Error::PoolTimedOut)
            || error
                .as_database_error()
                .and_then(|database_error| database_error.code())
                .is_some_and(|code| code == "5" || code == "6");
        if busy {
            Self::new(
                StatusCode::SERVICE_UNAVAILABLE,
                "database_unavailable",
                "the database is temporarily unavailable",
                request_id,
            )
        } else {
            tracing::error!(error = %error, "database operation failed");
            Self::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal_error",
                "an internal error occurred",
                request_id,
            )
        }
    }

    pub fn setup_response(self, setup_required: bool) -> Response {
        let body = SetupErrorEnvelope {
            error: self.body(),
            setup_required,
        };
        (self.status, Json(body)).into_response()
    }

    fn body(&self) -> ErrorBody<'_> {
        ErrorBody {
            code: &self.code,
            message: &self.message,
            request_id: self.request_id.to_string(),
            fields: self.fields.as_ref(),
        }
    }
}

#[derive(Serialize)]
struct ErrorEnvelope<'a> {
    error: ErrorBody<'a>,
}

#[derive(Serialize)]
struct ErrorBody<'a> {
    code: &'a str,
    message: &'a str,
    request_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    fields: Option<&'a BTreeMap<String, FieldIssue>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct FieldIssue {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meta: Option<Value>,
}

impl FieldIssue {
    pub fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            meta: None,
        }
    }

    pub fn with_meta(mut self, meta: Value) -> Self {
        self.meta = Some(meta);
        self
    }
}

#[derive(Serialize)]
struct SetupErrorEnvelope<'a> {
    error: ErrorBody<'a>,
    setup_required: bool,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = ErrorEnvelope { error: self.body() };
        (self.status, Json(body)).into_response()
    }
}

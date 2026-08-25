use std::{future::Future, time::Duration};

use axum::{
    Json, Router,
    body::Body,
    extract::{DefaultBodyLimit, Extension},
    http::{Request, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::get,
};
use serde::Serialize;
use tracing::Instrument;

use crate::{
    api,
    api::auth::new_token,
    config::Config,
    error::{ApiError, RequestId},
    state::AppState,
    store::{StoreError, Stores},
    tls, webui,
};

pub fn router(state: AppState) -> Router {
    let health = Router::new()
        .route("/", get(health))
        .method_not_allowed_fallback(health_method_not_allowed)
        .fallback(health_not_found);
    let management = Router::new()
        .nest("/v1", api::router())
        .fallback(api_not_found);
    let compatibility = Router::new().fallback(api_not_found);

    Router::new()
        .nest("/health", health)
        .nest("/api", management)
        .nest("/v1", compatibility)
        .fallback(webui::serve)
        .with_state(state)
        .layer(DefaultBodyLimit::max(1024 * 1024))
        .layer(middleware::from_fn(request_id))
}

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error(transparent)]
    Store(#[from] StoreError),
    #[error("database bootstrap preparation failed: {0}")]
    Database(#[source] sqlx::Error),
    #[error(transparent)]
    Tls(#[from] tls::TlsError),
    #[error("server failed before or during listening: {0}")]
    Server(#[source] std::io::Error),
    #[error("server stopped before reporting a listening address")]
    DidNotListen,
}

pub async fn run(config: Config) -> Result<(), AppError> {
    let stores = Stores::open(&config.data_dir).await?;
    let (bootstrap_token, bootstrap_digest) =
        new_token().map_err(|error| AppError::Server(std::io::Error::other(error.to_string())))?;
    if crate::store::sessions::prepare_bootstrap(&stores.control, &bootstrap_digest)
        .await
        .map_err(AppError::Database)?
    {
        tracing::warn!(%bootstrap_token, "kuroko has not finished initializing");
    }
    let state = AppState::new(stores.clone(), config.tls.is_some());
    let result = if let Some(tls_config) = config.tls.as_ref() {
        let rustls = tls::load(tls_config).await?;
        let handle = axum_server::Handle::new();
        let server = axum_server::bind_rustls(config.listen, rustls)
            .handle(handle.clone())
            .serve(router(state).into_make_service());
        run_server(server, handle).await
    } else {
        let handle = axum_server::Handle::new();
        let server = axum_server::bind(config.listen)
            .handle(handle.clone())
            .serve(router(state).into_make_service());
        run_server(server, handle).await
    };
    stores.close().await;
    result
}

async fn run_server<S>(server: S, handle: axum_server::Handle) -> Result<(), AppError>
where
    S: Future<Output = Result<(), std::io::Error>> + Send + 'static,
{
    let mut server = Box::pin(server);
    let address = tokio::select! {
        address = handle.listening() => address.ok_or(AppError::DidNotListen)?,
        result = &mut server => return result.map_err(AppError::Server),
    };
    tracing::info!(%address, "kuroko listening");

    tokio::select! {
        result = &mut server => result.map_err(AppError::Server),
        _ = tokio::signal::ctrl_c() => {
            tracing::info!("shutdown signal received");
            handle.graceful_shutdown(Some(Duration::from_secs(30)));
            server.await.map_err(AppError::Server)
        }
    }
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
}

async fn health() -> Json<HealthResponse> {
    Json(HealthResponse { status: "ok" })
}

async fn health_not_found(Extension(request_id): Extension<RequestId>) -> ApiError {
    ApiError::not_found(request_id)
}

async fn health_method_not_allowed(Extension(request_id): Extension<RequestId>) -> Response {
    let mut response =
        ApiError::from_framework_status(axum::http::StatusCode::METHOD_NOT_ALLOWED, request_id)
            .into_response();
    response
        .headers_mut()
        .insert(header::ALLOW, header::HeaderValue::from_static("GET,HEAD"));
    response
}

async fn api_not_found(Extension(request_id): Extension<RequestId>) -> ApiError {
    ApiError::not_found(request_id)
}

async fn request_id(mut request: Request<Body>, next: Next) -> Response {
    let request_id = RequestId::new();
    let header_value = header::HeaderValue::from_str(&request_id.to_string())
        .expect("UUID request IDs are valid header values");
    request.headers_mut().insert(
        header::HeaderName::from_static("x-request-id"),
        header_value.clone(),
    );
    request.extensions_mut().insert(request_id);

    let method = request.method().clone();
    let uri = request.uri().clone();
    let span = tracing::info_span!(
        "http_request",
        request_id = %request_id,
        method = %method,
        uri = %uri,
    );
    let mut response = next.run(request).instrument(span).await;
    response.headers_mut().insert(
        header::HeaderName::from_static("x-request-id"),
        header_value,
    );
    response
}

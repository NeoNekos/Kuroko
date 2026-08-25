use axum::{
    body::{Body, to_bytes},
    http::{Method, Request, StatusCode, header},
};
use kuroko::{app, state::AppState, store::Stores};
use serde_json::Value;
use tempfile::TempDir;
use tower::ServiceExt;
use uuid::Uuid;

#[tokio::test]
async fn health_is_json_and_replaces_client_request_ids() {
    let fixture = Fixture::new().await;
    let supplied = "00000000-0000-0000-0000-000000000000";
    let response = fixture
        .router
        .clone()
        .oneshot(
            Request::builder()
                .uri("/health")
                .header("x-request-id", supplied)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        response.headers().get(header::CONTENT_TYPE).unwrap(),
        "application/json"
    );
    let request_id = response
        .headers()
        .get("x-request-id")
        .unwrap()
        .to_str()
        .unwrap();
    assert_ne!(request_id, supplied);
    Uuid::parse_str(request_id).unwrap();
    let body = json_body(response).await;
    assert_eq!(body, serde_json::json!({ "status": "ok" }));
}

#[tokio::test]
async fn reserved_api_misses_use_the_json_error_contract() {
    let fixture = Fixture::new().await;
    let response = fixture
        .router
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/v1/does-not-exist")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let request_id = response
        .headers()
        .get("x-request-id")
        .unwrap()
        .to_str()
        .unwrap()
        .to_owned();
    let body = json_body(response).await;
    assert_eq!(body["error"]["code"], "not_found");
    assert_eq!(body["error"]["message"], "resource not found");
    assert_eq!(body["error"]["request_id"], request_id);
    assert!(body["error"].get("fields").is_none());
}

#[tokio::test]
async fn embedded_webui_has_stable_cache_and_spa_boundaries() {
    let fixture = Fixture::new().await;

    let index = get(&fixture.router, "/", Method::GET).await;
    assert_eq!(index.status(), StatusCode::OK);
    assert_eq!(
        index.headers().get(header::CACHE_CONTROL).unwrap(),
        "no-cache"
    );
    assert!(
        index
            .headers()
            .get(header::CONTENT_TYPE)
            .unwrap()
            .to_str()
            .unwrap()
            .starts_with("text/html")
    );
    let index_bytes = to_bytes(index.into_body(), 1024 * 1024).await.unwrap();
    let index_text = String::from_utf8(index_bytes.to_vec()).unwrap();
    let asset_path = first_asset_path(&index_text);

    let asset = get(&fixture.router, &asset_path, Method::HEAD).await;
    assert_eq!(asset.status(), StatusCode::OK);
    assert_eq!(
        asset.headers().get(header::CACHE_CONTROL).unwrap(),
        "public, max-age=31536000, immutable"
    );
    assert!(asset.headers().get(header::CONTENT_LENGTH).is_some());
    assert!(to_bytes(asset.into_body(), 1024).await.unwrap().is_empty());

    let spa = get(&fixture.router, "/groups/42", Method::GET).await;
    assert_eq!(spa.status(), StatusCode::OK);
    assert_eq!(
        spa.headers().get(header::CACHE_CONTROL).unwrap(),
        "no-cache"
    );

    let missing_asset = get(&fixture.router, "/assets/missing.js", Method::GET).await;
    assert_eq!(missing_asset.status(), StatusCode::NOT_FOUND);
    assert!(missing_asset.headers().get(header::CONTENT_TYPE).is_none());

    let reserved = get(&fixture.router, "/api/not-a-route", Method::GET).await;
    assert_eq!(reserved.status(), StatusCode::NOT_FOUND);
    assert!(
        reserved
            .headers()
            .get(header::CONTENT_TYPE)
            .unwrap()
            .to_str()
            .unwrap()
            .starts_with("application/json")
    );
}

struct Fixture {
    _temp: TempDir,
    router: axum::Router,
}

impl Fixture {
    async fn new() -> Self {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        let router = app::router(AppState::new(stores, false));
        Self {
            _temp: temp,
            router,
        }
    }
}

async fn json_body(response: axum::response::Response) -> Value {
    let bytes = to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    serde_json::from_slice(&bytes).unwrap()
}

async fn get(router: &axum::Router, uri: &str, method: Method) -> axum::response::Response {
    router
        .clone()
        .oneshot(
            Request::builder()
                .method(method)
                .uri(uri)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap()
}

fn first_asset_path(index: &str) -> String {
    let start = index
        .find("/assets/")
        .expect("built index references an asset");
    let suffix = &index[start..];
    let end = suffix
        .find(['\"', '\''])
        .expect("asset path is delimited in index.html");
    suffix[..end].to_owned()
}

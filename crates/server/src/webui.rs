use axum::{
    body::Body,
    http::{Method, StatusCode, Uri, header},
    response::Response,
};
use rust_embed::RustEmbed;

#[derive(RustEmbed)]
#[folder = "../webui/dist/"]
struct WebAssets;

pub async fn serve(method: Method, uri: Uri) -> Response {
    if method != Method::GET && method != Method::HEAD {
        return not_found();
    }

    let requested = uri.path().trim_start_matches('/');
    let asset = if requested.is_empty() {
        WebAssets::get("index.html").map(|file| ("index.html", file))
    } else if let Some(file) = WebAssets::get(requested) {
        Some((requested, file))
    } else if requested.starts_with("assets/") {
        None
    } else {
        WebAssets::get("index.html").map(|file| ("index.html", file))
    };

    let Some((path, file)) = asset else {
        return not_found();
    };
    let length = file.data.len();
    let body = if method == Method::HEAD {
        Body::empty()
    } else {
        Body::from(file.data.into_owned())
    };
    let mut response = Response::new(body);
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        header::HeaderValue::from_str(file.metadata.mimetype())
            .expect("embedded MIME types are valid header values"),
    );
    response.headers_mut().insert(
        header::CONTENT_LENGTH,
        header::HeaderValue::from_str(&length.to_string())
            .expect("content lengths are valid header values"),
    );
    let cache_control = if path.starts_with("assets/") {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        header::HeaderValue::from_static(cache_control),
    );
    response
}

fn not_found() -> Response {
    let mut response = Response::new(Body::empty());
    *response.status_mut() = StatusCode::NOT_FOUND;
    response
}

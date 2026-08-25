mod support;

use std::collections::BTreeSet;

use rcgen::{CertifiedKey, generate_simple_self_signed};
use reqwest::{StatusCode, header};
use serde_json::{Value, json};
use tempfile::TempDir;
use uuid::Uuid;

use support::process::TestProcess;

#[tokio::test]
async fn invalid_cookie_reports_setup_state_before_and_after_bootstrap() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let cookie = format!("kuroko_session={}", Uuid::new_v4());

    let before_bootstrap = client
        .get(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(before_bootstrap.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(
        before_bootstrap.json::<Value>().await.unwrap()["setup_required"],
        true
    );

    let bootstrap = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({
            "username": "root",
            "password": "correct horse battery staple",
            "bootstrap_token": process.bootstrap_token().await,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(bootstrap.status(), StatusCode::CREATED);

    let after_bootstrap = client
        .get(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(after_bootstrap.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(
        after_bootstrap.json::<Value>().await.unwrap()["setup_required"],
        false
    );
}

#[tokio::test]
async fn bootstrap_trims_username_before_storage_and_login() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();

    let bootstrap = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({
            "username": "  root  ",
            "password": "correct horse battery staple",
            "bootstrap_token": process.bootstrap_token().await,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(bootstrap.status(), StatusCode::CREATED);

    let login = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({
            "username": "root",
            "password": "correct horse battery staple",
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(login.status(), StatusCode::OK);
    assert_eq!(
        login.json::<Value>().await.unwrap()["user"]["username"],
        "root"
    );
}

#[tokio::test]
async fn bootstrap_probe_session_and_logout_work_over_real_http() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();

    let probe = client
        .get(format!("{}/api/v1/session", process.base_url))
        .send()
        .await
        .unwrap();
    assert_eq!(probe.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(probe.json::<Value>().await.unwrap()["setup_required"], true);

    let bootstrap_token = process.bootstrap_token().await;
    let bootstrap = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({
            "username": "root",
            "password": "correct horse battery staple",
            "bootstrap_token": bootstrap_token,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(bootstrap.status(), StatusCode::CREATED);
    let set_cookie = bootstrap
        .headers()
        .get(header::SET_COOKIE)
        .unwrap()
        .to_str()
        .unwrap()
        .to_owned();
    assert!(set_cookie.contains("kuroko_session="));
    assert!(set_cookie.contains("HttpOnly"));
    assert!(set_cookie.contains("SameSite=Lax"));
    assert!(set_cookie.contains("Path=/"));
    assert!(!set_cookie.contains("Secure"));
    let cookie = set_cookie.split(';').next().unwrap().to_owned();
    let bootstrap_body = bootstrap.json::<Value>().await.unwrap();
    assert_eq!(bootstrap_body["user"]["role"], "root");

    let current = client
        .get(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(current.status(), StatusCode::OK);
    assert_eq!(
        current.json::<Value>().await.unwrap()["user"]["username"],
        "root"
    );

    let repeated = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({
            "username": "another-root",
            "password": "another acceptable password",
            "bootstrap_token": process.bootstrap_token().await,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(repeated.status(), StatusCode::CONFLICT);

    let logout = client
        .delete(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(logout.status(), StatusCode::NO_CONTENT);
    assert!(logout.headers().get(header::SET_COOKIE).is_some());

    let after_logout = client
        .get(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(after_logout.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(
        after_logout.json::<Value>().await.unwrap()["setup_required"],
        false
    );
}

#[tokio::test]
async fn concurrent_bootstrap_has_one_winner_and_one_conflict() {
    let process = TestProcess::start_http().await;
    let token = process.bootstrap_token().await;
    let url = format!("{}/api/v1/session", process.base_url);
    let first = reqwest::Client::new()
        .post(&url)
        .json(&json!({
            "username": "root-a",
            "password": "correct horse battery staple",
            "bootstrap_token": token,
        }))
        .send();
    let second = reqwest::Client::new()
        .post(&url)
        .json(&json!({
            "username": "root-b",
            "password": "another correct horse battery staple",
            "bootstrap_token": process.bootstrap_token().await,
        }))
        .send();

    let (first, second) = tokio::join!(first, second);
    let statuses = BTreeSet::from([
        first.unwrap().status().as_u16(),
        second.unwrap().status().as_u16(),
    ]);
    assert_eq!(
        statuses,
        BTreeSet::from([StatusCode::CREATED.as_u16(), StatusCode::CONFLICT.as_u16()])
    );

    let root_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE role = 'root'")
        .fetch_one(
            &sqlx::SqlitePool::connect(&format!(
                "sqlite:{}",
                process.data_dir.join("control.sqlite").display()
            ))
            .await
            .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(root_count, 1);
}

#[tokio::test]
async fn restart_rotates_pending_bootstrap_and_preserves_completed_setup() {
    let installation = TempDir::new().unwrap();
    let first = TestProcess::start_http_in(installation.path()).await;
    let stale_token = first.bootstrap_token().await;
    drop(first);

    let second = TestProcess::start_http_in(installation.path()).await;
    let current_token = second.bootstrap_token().await;
    assert_ne!(stale_token, current_token);
    let client = reqwest::Client::new();
    let stale = client
        .post(format!("{}/api/v1/session", second.base_url))
        .json(&json!({
            "username": "root",
            "password": "correct horse battery staple",
            "bootstrap_token": stale_token,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(stale.status(), StatusCode::UNAUTHORIZED);
    let initialized = client
        .post(format!("{}/api/v1/session", second.base_url))
        .json(&json!({
            "username": "root",
            "password": "correct horse battery staple",
            "bootstrap_token": current_token,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(initialized.status(), StatusCode::CREATED);
    drop(second);

    let third = TestProcess::start_http_in(installation.path()).await;
    let probe = client
        .get(format!("{}/api/v1/session", third.base_url))
        .send()
        .await
        .unwrap();
    assert_eq!(probe.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(
        probe.json::<Value>().await.unwrap()["setup_required"],
        false
    );
    let login = client
        .post(format!("{}/api/v1/session", third.base_url))
        .json(&json!({
            "username": "root",
            "password": "correct horse battery staple"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(login.status(), StatusCode::OK);
}

#[tokio::test]
async fn https_sessions_set_secure_cookies() {
    let CertifiedKey { cert, signing_key } =
        generate_simple_self_signed(vec!["localhost".to_owned()]).unwrap();
    let cert_pem = cert.pem();
    let process = TestProcess::start_https(&cert_pem, &signing_key.serialize_pem()).await;
    let client = reqwest::Client::builder()
        .add_root_certificate(reqwest::Certificate::from_pem(cert_pem.as_bytes()).unwrap())
        .build()
        .unwrap();
    let response = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({
            "username": "root",
            "password": "correct horse battery staple",
            "bootstrap_token": process.bootstrap_token().await,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::CREATED);
    assert!(
        response
            .headers()
            .get(header::SET_COOKIE)
            .unwrap()
            .to_str()
            .unwrap()
            .contains("Secure")
    );
}

#[tokio::test]
async fn session_json_rejections_use_the_stable_error_contract() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let url = format!("{}/api/v1/session", process.base_url);

    let missing_content_type = client.post(&url).body("{}").send().await.unwrap();
    assert_eq!(
        missing_content_type.status(),
        StatusCode::UNSUPPORTED_MEDIA_TYPE
    );
    assert_eq!(
        missing_content_type.json::<Value>().await.unwrap()["error"]["code"],
        "unsupported_media_type"
    );

    let malformed = client
        .post(&url)
        .header(header::CONTENT_TYPE, "application/json")
        .body("{")
        .send()
        .await
        .unwrap();
    assert_eq!(malformed.status(), StatusCode::BAD_REQUEST);
    assert_eq!(
        malformed.json::<Value>().await.unwrap()["error"]["code"],
        "invalid_request"
    );

    let invalid_fields = client
        .post(&url)
        .header(header::CONTENT_TYPE, "application/json")
        .json(&json!({ "username": "", "password": "short" }))
        .send()
        .await
        .unwrap();
    assert_eq!(invalid_fields.status(), StatusCode::BAD_REQUEST);
    let invalid_fields = invalid_fields.json::<Value>().await.unwrap();
    assert_eq!(
        invalid_fields["error"]["fields"]["/username"]["code"],
        "required"
    );
    assert_eq!(
        invalid_fields["error"]["fields"]["/password"]["code"],
        "too_short"
    );

    let oversized = client
        .post(&url)
        .header(header::CONTENT_TYPE, "application/json")
        .body(" ".repeat(1024 * 1024 + 1))
        .send()
        .await
        .unwrap();
    assert_eq!(oversized.status(), StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(
        oversized.json::<Value>().await.unwrap()["error"]["code"],
        "payload_too_large"
    );
}

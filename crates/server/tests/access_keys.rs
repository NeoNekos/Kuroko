mod support;

use reqwest::{StatusCode, header};
use serde_json::{Value, json};
use sqlx::Row;

use support::process::TestProcess;

#[tokio::test]
async fn access_keys_are_visible_and_editable_only_to_their_owner() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let root_cookie = bootstrap(&process, &client).await;
    let granted = create_group(&process, &client, &root_cookie, "Granted").await;
    let ungranted = create_group(&process, &client, &root_cookie, "Ungranted").await;
    create_user(&process, &client, &root_cookie, "member", &[granted]).await;
    let member_cookie = login(&process, &client, "member", "member initial password").await;

    let created = client
        .post(format!("{}/api/v1/access-keys", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .json(&json!({
            "name": "Laptop",
            "group_id": granted,
            "allowed_models": ["  gpt-5  ", "claude-opus"],
            "cost_limit_units": 5_000_000,
            "max_concurrency": 4,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::CREATED);
    let created = created.json::<Value>().await.unwrap();
    let key_id = created["id"].as_i64().unwrap();
    let secret = created["secret"].as_str().unwrap().to_owned();
    assert!(secret.starts_with("sk_"), "secret must carry the prefix");
    assert_eq!(created["allowed_models"], json!(["claude-opus", "gpt-5"]));
    assert_eq!(created["lifetime_cost_units"], 0);
    assert_eq!(created["cost_limit_units"], 5_000_000);
    assert_eq!(created["max_concurrency"], 4);
    assert!(created["last_used_at_ms"].is_null());
    assert!(created["expires_at_ms"].is_null());

    for group_id in [ungranted, 999_999] {
        let rejected = client
            .post(format!("{}/api/v1/access-keys", process.base_url))
            .header(header::COOKIE, &member_cookie)
            .json(&json!({ "name": "Rejected", "group_id": group_id }))
            .send()
            .await
            .unwrap();
        assert_eq!(rejected.status(), StatusCode::BAD_REQUEST);
        let rejected = rejected.json::<Value>().await.unwrap();
        assert_eq!(
            rejected["error"]["fields"]["/group_id"]["code"], "references_missing_resources",
            "group {group_id} must be refused without disclosing why"
        );
    }

    let root_view = client
        .get(format!("{}/api/v1/access-keys", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(root_view.status(), StatusCode::OK);
    assert_eq!(
        root_view.json::<Value>().await.unwrap()["items"],
        json!([]),
        "root must not see another user's keys"
    );

    for method in ["GET", "PATCH", "DELETE"] {
        let url = format!("{}/api/v1/access-keys/{key_id}", process.base_url);
        let mut request = match method {
            "GET" => client.get(url),
            "PATCH" => client.patch(url).json(&json!({ "enabled": false })),
            _ => client.delete(url),
        };
        request = request.header(header::COOKIE, &root_cookie);
        assert_eq!(
            request.send().await.unwrap().status(),
            StatusCode::NOT_FOUND,
            "{method} on another user's key must look absent"
        );
    }

    let own = client
        .get(format!("{}/api/v1/access-keys/{key_id}", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(own.status(), StatusCode::OK);
    assert_eq!(own.json::<Value>().await.unwrap()["secret"], secret);
}

#[tokio::test]
async fn expiry_quota_and_model_filter_edits_survive_a_full_patch_cycle() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let root_cookie = bootstrap(&process, &client).await;
    let group = create_group(&process, &client, &root_cookie, "Default").await;
    create_user(&process, &client, &root_cookie, "member", &[group]).await;
    let member_cookie = login(&process, &client, "member", "member initial password").await;
    let key_id = create_key(&process, &client, &member_cookie, "Laptop", group).await;
    let url = format!("{}/api/v1/access-keys/{key_id}", process.base_url);

    let patched = client
        .patch(&url)
        .header(header::COOKIE, &member_cookie)
        .json(&json!({
            "name": "  Desktop  ",
            "allowed_models": ["gpt-5"],
            "expires_at_ms": 1,
            "max_concurrency": 2,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(patched.status(), StatusCode::OK);
    let patched = patched.json::<Value>().await.unwrap();
    assert_eq!(patched["name"], "Desktop");
    assert_eq!(patched["allowed_models"], json!(["gpt-5"]));
    assert_eq!(patched["expires_at_ms"], 1);

    let expired_but_readable = client
        .get(&url)
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(
        expired_but_readable.status(),
        StatusCode::OK,
        "an expired key stays visible so its expiry can be extended"
    );

    let cleared = client
        .patch(&url)
        .header(header::COOKIE, &member_cookie)
        .json(&json!({
            "allowed_models": [],
            "expires_at_ms": null,
            "cost_limit_units": null,
            "max_concurrency": null,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(cleared.status(), StatusCode::OK);
    let cleared = cleared.json::<Value>().await.unwrap();
    assert_eq!(cleared["allowed_models"], json!([]));
    assert!(cleared["expires_at_ms"].is_null());
    assert!(cleared["cost_limit_units"].is_null());
    assert!(cleared["max_concurrency"].is_null());

    for (body, pointer, code) in [
        (json!({}), "/body", "required"),
        (
            json!({ "max_concurrency": 0 }),
            "/max_concurrency",
            "must_be_positive",
        ),
        (
            json!({ "cost_limit_units": -1 }),
            "/cost_limit_units",
            "must_be_non_negative",
        ),
        (json!({ "name": "   " }), "/name", "required"),
        (
            json!({ "allowed_models": null }),
            "/allowed_models",
            "invalid",
        ),
        (
            json!({ "allowed_models": ["gpt-5", " gpt-5 "] }),
            "/allowed_models",
            "duplicate_items",
        ),
    ] {
        let rejected = client
            .patch(&url)
            .header(header::COOKIE, &member_cookie)
            .json(&body)
            .send()
            .await
            .unwrap();
        assert_eq!(rejected.status(), StatusCode::BAD_REQUEST, "{body}");
        let rejected = rejected.json::<Value>().await.unwrap();
        assert_eq!(rejected["error"]["code"], "validation_failed", "{body}");
        assert_eq!(rejected["error"]["fields"][pointer]["code"], code, "{body}");
    }
}

#[tokio::test]
async fn soft_deleted_keys_lose_their_secret_and_never_reuse_an_id() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let root_cookie = bootstrap(&process, &client).await;
    let group = create_group(&process, &client, &root_cookie, "Default").await;
    create_user(&process, &client, &root_cookie, "member", &[group]).await;
    let member_cookie = login(&process, &client, "member", "member initial password").await;
    let key_id = create_key(&process, &client, &member_cookie, "Laptop", group).await;

    let deleted = client
        .delete(format!("{}/api/v1/access-keys/{key_id}", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(deleted.status(), StatusCode::NO_CONTENT);
    let absent = client
        .get(format!("{}/api/v1/access-keys/{key_id}", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(absent.status(), StatusCode::NOT_FOUND);

    let recreated = create_key(&process, &client, &member_cookie, "Laptop", group).await;
    assert_ne!(recreated, key_id, "tombstoned IDs must not be reused");

    let pool = sqlx::SqlitePool::connect(&format!(
        "sqlite:{}",
        process.data_dir.join("control.sqlite").display()
    ))
    .await
    .unwrap();
    let tombstone =
        sqlx::query("SELECT name, secret, enabled, deleted_at_ms FROM access_keys WHERE id = ?")
            .bind(key_id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(tombstone.get::<String, _>("name"), "Laptop");
    assert!(tombstone.get::<Option<String>, _>("secret").is_none());
    assert!(!tombstone.get::<bool, _>("enabled"));
    assert!(tombstone.get::<Option<i64>, _>("deleted_at_ms").is_some());
    pool.close().await;
}

#[tokio::test]
async fn root_also_needs_a_granted_group_before_it_can_hold_a_key() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let root_cookie = bootstrap(&process, &client).await;
    let group = create_group(&process, &client, &root_cookie, "Default").await;
    let root_id = current_user_id(&process, &client, &root_cookie).await;

    let refused = client
        .post(format!("{}/api/v1/access-keys", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({ "name": "Root key", "group_id": group }))
        .send()
        .await
        .unwrap();
    assert_eq!(
        refused.status(),
        StatusCode::BAD_REQUEST,
        "managing groups is not the same as being granted one"
    );
    assert_eq!(
        selectable_groups(&process, &client, &root_cookie).await,
        json!([]),
        "the self-service view reports what root may actually select"
    );

    let granted = client
        .patch(format!("{}/api/v1/users/{root_id}", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({ "group_ids": [group] }))
        .send()
        .await
        .unwrap();
    assert_eq!(granted.status(), StatusCode::OK);
    assert_eq!(
        selectable_groups(&process, &client, &root_cookie)
            .await
            .as_array()
            .unwrap()
            .len(),
        1
    );

    let accepted = client
        .post(format!("{}/api/v1/access-keys", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({ "name": "Root key", "group_id": group }))
        .send()
        .await
        .unwrap();
    assert_eq!(accepted.status(), StatusCode::CREATED);
}

async fn bootstrap(process: &TestProcess, client: &reqwest::Client) -> String {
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
    cookie(&response)
}

async fn login(
    process: &TestProcess,
    client: &reqwest::Client,
    username: &str,
    password: &str,
) -> String {
    let response = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({ "username": username, "password": password }))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    cookie(&response)
}

async fn create_group(
    process: &TestProcess,
    client: &reqwest::Client,
    cookie: &str,
    name: &str,
) -> i64 {
    let response = client
        .post(format!("{}/api/v1/groups", process.base_url))
        .header(header::COOKIE, cookie)
        .json(&json!({ "name": name }))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::CREATED);
    identifier(response).await
}

async fn create_user(
    process: &TestProcess,
    client: &reqwest::Client,
    root_cookie: &str,
    username: &str,
    group_ids: &[i64],
) -> i64 {
    let response = client
        .post(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, root_cookie)
        .json(&json!({
            "username": username,
            "password": format!("{username} initial password"),
            "role": "user",
            "group_ids": group_ids,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::CREATED);
    identifier(response).await
}

async fn create_key(
    process: &TestProcess,
    client: &reqwest::Client,
    cookie: &str,
    name: &str,
    group_id: i64,
) -> i64 {
    let response = client
        .post(format!("{}/api/v1/access-keys", process.base_url))
        .header(header::COOKIE, cookie)
        .json(&json!({ "name": name, "group_id": group_id }))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::CREATED);
    identifier(response).await
}

async fn selectable_groups(process: &TestProcess, client: &reqwest::Client, cookie: &str) -> Value {
    let response = client
        .get(format!("{}/api/v1/groups?scope=self", process.base_url))
        .header(header::COOKIE, cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    response.json::<Value>().await.unwrap()["items"].clone()
}

async fn current_user_id(process: &TestProcess, client: &reqwest::Client, cookie: &str) -> i64 {
    client
        .get(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, cookie)
        .send()
        .await
        .unwrap()
        .json::<Value>()
        .await
        .unwrap()["user"]["id"]
        .as_i64()
        .unwrap()
}

async fn identifier(response: reqwest::Response) -> i64 {
    response.json::<Value>().await.unwrap()["id"]
        .as_i64()
        .unwrap()
}

fn cookie(response: &reqwest::Response) -> String {
    response
        .headers()
        .get(header::SET_COOKIE)
        .unwrap()
        .to_str()
        .unwrap()
        .split(';')
        .next()
        .unwrap()
        .to_owned()
}

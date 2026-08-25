mod support;

use reqwest::{StatusCode, header};
use serde_json::{Value, json};
use sqlx::Row;

use support::process::TestProcess;

#[tokio::test]
async fn root_manages_users_groups_quotas_tombstones_and_session_lifecycle() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let root_cookie = bootstrap(&process, &client).await;
    let first_group = create_group(&process, &client, &root_cookie, "First").await;
    let second_group = create_group(&process, &client, &root_cookie, "Second").await;

    let created = client
        .post(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({
            "username": "member",
            "password": "member initial password",
            "role": "user",
            "group_ids": [first_group],
            "cost_limit_units": 5000000,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::CREATED);
    let created = created.json::<Value>().await.unwrap();
    let user_id = created["id"].as_i64().unwrap();
    assert_eq!(created["group_ids"], json!([first_group]));
    assert_eq!(created["cost_limit_units"], 5_000_000);
    assert!(created.get("password_hash").is_none());

    let duplicate = client
        .post(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({
            "username": "member",
            "password": "another member password",
            "role": "user"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(duplicate.status(), StatusCode::CONFLICT);
    let duplicate = duplicate.json::<Value>().await.unwrap();
    assert_eq!(duplicate["error"]["code"], "username_conflict");
    assert_eq!(
        duplicate["error"]["fields"]["/username"]["code"],
        "conflict"
    );

    let missing_group = client
        .post(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({
            "username": "missing-group",
            "password": "missing group password",
            "role": "user",
            "group_ids": [999999]
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(missing_group.status(), StatusCode::BAD_REQUEST);
    let missing_group = missing_group.json::<Value>().await.unwrap();
    assert_eq!(
        missing_group["error"]["fields"]["/group_ids"]["code"],
        "references_missing_resources"
    );
    assert_eq!(
        missing_group["error"]["fields"]["/group_ids"]["meta"]["ids"],
        json!([999999])
    );

    let member_cookie = login(&process, &client, "member", "member initial password").await;

    let patch = client
        .patch(format!("{}/api/v1/users/{user_id}", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({
            "group_ids": [second_group],
            "cost_limit_units": null
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(patch.status(), StatusCode::OK);
    let patch = patch.json::<Value>().await.unwrap();
    assert_eq!(patch["group_ids"], json!([second_group]));
    assert!(patch["cost_limit_units"].is_null());

    let retained_after_group_change = client
        .get(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(retained_after_group_change.status(), StatusCode::OK);

    let member_groups = client
        .get(format!("{}/api/v1/groups", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(member_groups.status(), StatusCode::OK);
    let member_groups = member_groups.json::<Value>().await.unwrap();
    assert_eq!(member_groups["items"].as_array().unwrap().len(), 1);
    assert_eq!(member_groups["items"][0]["id"], second_group);

    let forbidden = client
        .get(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(forbidden.status(), StatusCode::FORBIDDEN);

    let password_change = client
        .patch(format!("{}/api/v1/users/{user_id}", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({ "password": "member replacement password" }))
        .send()
        .await
        .unwrap();
    assert_eq!(password_change.status(), StatusCode::OK);
    let retained_after_password_change = client
        .get(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(retained_after_password_change.status(), StatusCode::OK);

    let old_password = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({
            "username": "member",
            "password": "member initial password"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(old_password.status(), StatusCode::UNAUTHORIZED);
    let replacement_cookie =
        login(&process, &client, "member", "member replacement password").await;

    let disabled = client
        .patch(format!("{}/api/v1/users/{user_id}", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({ "enabled": false }))
        .send()
        .await
        .unwrap();
    assert_eq!(disabled.status(), StatusCode::OK);
    for cookie in [&member_cookie, &replacement_cookie] {
        let revoked = client
            .get(format!("{}/api/v1/session", process.base_url))
            .header(header::COOKIE, cookie)
            .send()
            .await
            .unwrap();
        assert_eq!(revoked.status(), StatusCode::UNAUTHORIZED);
    }

    let reenabled = client
        .patch(format!("{}/api/v1/users/{user_id}", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({ "enabled": true }))
        .send()
        .await
        .unwrap();
    assert_eq!(reenabled.status(), StatusCode::OK);
    let delete_cookie = login(&process, &client, "member", "member replacement password").await;

    let root_id = current_user_id(&process, &client, &root_cookie).await;
    for body in [json!({ "enabled": false }), json!({ "role": "admin" })] {
        let invariant = client
            .patch(format!("{}/api/v1/users/{root_id}", process.base_url))
            .header(header::COOKIE, &root_cookie)
            .json(&body)
            .send()
            .await
            .unwrap();
        assert_eq!(invariant.status(), StatusCode::CONFLICT);
    }
    let root_delete = client
        .delete(format!("{}/api/v1/users/{root_id}", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(root_delete.status(), StatusCode::CONFLICT);

    let deleted = client
        .delete(format!("{}/api/v1/users/{user_id}", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(deleted.status(), StatusCode::NO_CONTENT);
    let revoked_after_delete = client
        .get(format!("{}/api/v1/session", process.base_url))
        .header(header::COOKIE, &delete_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(revoked_after_delete.status(), StatusCode::UNAUTHORIZED);

    let recreated = client
        .post(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({
            "username": "member",
            "password": "recreated member password",
            "role": "user"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(recreated.status(), StatusCode::CREATED);
    assert_ne!(recreated.json::<Value>().await.unwrap()["id"], user_id);

    let pool = sqlx::SqlitePool::connect(&format!(
        "sqlite:{}",
        process.data_dir.join("control.sqlite").display()
    ))
    .await
    .unwrap();
    let tombstone =
        sqlx::query("SELECT username, role, password_hash, deleted_at_ms FROM users WHERE id = ?")
            .bind(user_id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(tombstone.get::<String, _>("username"), "member");
    assert_eq!(tombstone.get::<String, _>("role"), "user");
    assert!(
        tombstone
            .get::<Option<String>, _>("password_hash")
            .is_none()
    );
    assert!(tombstone.get::<Option<i64>, _>("deleted_at_ms").is_some());
    let retained_grants: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM user_groups WHERE user_id = ?")
            .bind(user_id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(retained_grants, 1);
    pool.close().await;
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
    response.json::<Value>().await.unwrap()["id"]
        .as_i64()
        .unwrap()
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

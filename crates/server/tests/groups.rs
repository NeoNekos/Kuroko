mod support;

use reqwest::{StatusCode, header};
use serde_json::{Value, json};
use sqlx::Row;

use support::process::TestProcess;

#[tokio::test]
async fn group_rest_keeps_duplicate_names_and_tombstone_identity() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let cookie = bootstrap(&process, &client).await;

    let anonymous = client
        .get(format!("{}/api/v1/groups", process.base_url))
        .send()
        .await
        .unwrap();
    assert_eq!(anonymous.status(), StatusCode::UNAUTHORIZED);

    let first = create_group(&process, &client, &cookie, "  Shared  ", 1.234567).await;
    assert_eq!(first["name"], "Shared");
    assert_eq!(first["multiplier"], 1.234567);
    let first_id = first["id"].as_i64().unwrap();

    let second = create_group(&process, &client, &cookie, "Shared", 1.0).await;
    assert_ne!(second["id"], first["id"]);

    let list = client
        .get(format!("{}/api/v1/groups", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(list.status(), StatusCode::OK);
    assert_eq!(
        list.json::<Value>().await.unwrap()["items"]
            .as_array()
            .unwrap()
            .len(),
        2
    );

    let patch = client
        .patch(format!("{}/api/v1/groups/{first_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({ "enabled": false, "multiplier": 0.0 }))
        .send()
        .await
        .unwrap();
    assert_eq!(patch.status(), StatusCode::OK);
    let patch = patch.json::<Value>().await.unwrap();
    assert_eq!(patch["enabled"], false);
    assert_eq!(patch["multiplier"], 0.0);

    for body in [json!({}), json!({ "description": null })] {
        let invalid = client
            .patch(format!("{}/api/v1/groups/{first_id}", process.base_url))
            .header(header::COOKIE, &cookie)
            .json(&body)
            .send()
            .await
            .unwrap();
        assert_eq!(invalid.status(), StatusCode::BAD_REQUEST);
        assert_eq!(
            invalid.json::<Value>().await.unwrap()["error"]["code"],
            "validation_failed"
        );
    }

    let accumulated = client
        .patch(format!("{}/api/v1/groups/{first_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({ "name": "n".repeat(129), "multiplier": 1001.0 }))
        .send()
        .await
        .unwrap();
    assert_eq!(accumulated.status(), StatusCode::BAD_REQUEST);
    let accumulated = accumulated.json::<Value>().await.unwrap();
    assert_eq!(accumulated["error"]["fields"]["/name"]["code"], "too_long");
    assert_eq!(
        accumulated["error"]["fields"]["/multiplier"]["code"],
        "invalid"
    );

    let unknown_invalid = client
        .patch(format!("{}/api/v1/groups/999999", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({ "multiplier": 1001.0 }))
        .send()
        .await
        .unwrap();
    assert_eq!(unknown_invalid.status(), StatusCode::BAD_REQUEST);

    let unknown_valid = client
        .patch(format!("{}/api/v1/groups/999999", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({ "enabled": false }))
        .send()
        .await
        .unwrap();
    assert_eq!(unknown_valid.status(), StatusCode::NOT_FOUND);

    let deleted = client
        .delete(format!("{}/api/v1/groups/{first_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(deleted.status(), StatusCode::NO_CONTENT);
    let missing = client
        .get(format!("{}/api/v1/groups/{first_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);

    let pool = sqlx::SqlitePool::connect(&format!(
        "sqlite:{}",
        process.data_dir.join("control.sqlite").display()
    ))
    .await
    .unwrap();
    let row = sqlx::query("SELECT name, description, deleted_at_ms FROM groups WHERE id = ?")
        .bind(first_id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(row.get::<String, _>("name"), "Shared");
    assert_eq!(row.get::<String, _>("description"), "");
    assert!(row.get::<Option<i64>, _>("deleted_at_ms").is_some());
    pool.close().await;
}

#[tokio::test]
async fn admin_reads_groups_but_cannot_mutate_them_or_touch_users() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let root_cookie = bootstrap(&process, &client).await;

    let group = create_group(&process, &client, &root_cookie, "Root only", 1.0).await;
    let group_id = group["id"].as_i64().unwrap();
    let created = client
        .post(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, &root_cookie)
        .json(&json!({
            "username": "operator",
            "password": "operator password",
            "role": "admin"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::CREATED);
    let admin = created.json::<Value>().await.unwrap();
    let admin_id = admin["id"].as_i64().unwrap();
    let admin_cookie = login(&process, &client, "operator", "operator password").await;

    let readable = client
        .get(format!("{}/api/v1/groups", process.base_url))
        .header(header::COOKIE, &admin_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(readable.status(), StatusCode::OK);
    assert_eq!(
        readable.json::<Value>().await.unwrap()["items"]
            .as_array()
            .unwrap()
            .len(),
        1,
        "admin reads the full group list"
    );
    let readable_item = client
        .get(format!("{}/api/v1/groups/{group_id}", process.base_url))
        .header(header::COOKIE, &admin_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(readable_item.status(), StatusCode::OK);

    // The self-service view is about grants, not about the read permission, so
    // it stays empty for an admin nobody granted anything to.
    let own = client
        .get(format!("{}/api/v1/groups?scope=self", process.base_url))
        .header(header::COOKIE, &admin_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(own.status(), StatusCode::OK);
    assert_eq!(own.json::<Value>().await.unwrap()["items"], json!([]));

    let unknown_scope = client
        .get(format!("{}/api/v1/groups?scope=all", process.base_url))
        .header(header::COOKIE, &admin_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(unknown_scope.status(), StatusCode::BAD_REQUEST);
    assert_eq!(
        unknown_scope.json::<Value>().await.unwrap()["error"]["code"],
        "invalid_request"
    );

    let mutations = [
        client
            .post(format!("{}/api/v1/groups", process.base_url))
            .header(header::COOKIE, &admin_cookie)
            .json(&json!({"name": "forbidden"}))
            .send(),
        client
            .patch(format!("{}/api/v1/groups/{group_id}", process.base_url))
            .header(header::COOKIE, &admin_cookie)
            .json(&json!({"enabled": false}))
            .send(),
        client
            .delete(format!("{}/api/v1/groups/{group_id}", process.base_url))
            .header(header::COOKIE, &admin_cookie)
            .send(),
    ];
    for request in mutations {
        assert_eq!(request.await.unwrap().status(), StatusCode::FORBIDDEN);
    }

    let user_requests = [
        client
            .get(format!("{}/api/v1/users", process.base_url))
            .header(header::COOKIE, &admin_cookie)
            .send(),
        client
            .get(format!("{}/api/v1/users/{admin_id}", process.base_url))
            .header(header::COOKIE, &admin_cookie)
            .send(),
        client
            .post(format!("{}/api/v1/users", process.base_url))
            .header(header::COOKIE, &admin_cookie)
            .json(&json!({
                "username": "blocked",
                "password": "blocked password",
                "role": "user"
            }))
            .send(),
    ];
    for request in user_requests {
        assert_eq!(request.await.unwrap().status(), StatusCode::FORBIDDEN);
    }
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

async fn create_group(
    process: &TestProcess,
    client: &reqwest::Client,
    cookie: &str,
    name: &str,
    multiplier: f64,
) -> Value {
    let response = client
        .post(format!("{}/api/v1/groups", process.base_url))
        .header(header::COOKIE, cookie)
        .json(&json!({ "name": name, "multiplier": multiplier }))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::CREATED);
    response.json().await.unwrap()
}

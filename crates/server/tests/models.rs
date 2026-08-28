mod support;

use reqwest::{StatusCode, header};
use serde_json::{Value, json};

use support::process::TestProcess;

#[tokio::test]
async fn model_rest_round_trips_pricing_and_frees_the_logical_id_on_delete() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let cookie = bootstrap(&process, &client).await;

    let anonymous = client
        .get(format!("{}/api/v1/models", process.base_url))
        .send()
        .await
        .unwrap();
    assert_eq!(anonymous.status(), StatusCode::UNAUTHORIZED);

    let created = client
        .post(format!("{}/api/v1/models", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({
            "logical_model_id": "  anthropic/claude-sonnet-4-6  ",
            "display_name": "  Claude Sonnet 4.6  ",
            "description": "Balanced Anthropic model.",
            "vendor": " anthropic ",
            "input_price_per_mtok": 3.0,
            "output_price_per_mtok": 15.0,
            "cache_write_price_per_mtok": 3.75,
            "cache_read_price_per_mtok": 0.075
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::CREATED);
    let created = created.json::<Value>().await.unwrap();
    let model_id = created["id"].as_i64().unwrap();
    assert_eq!(created["logical_model_id"], "anthropic/claude-sonnet-4-6");
    assert_eq!(created["display_name"], "Claude Sonnet 4.6");
    assert_eq!(created["vendor"], "anthropic");
    assert_eq!(created["icon"], "");
    assert_eq!(created["enabled"], true);
    assert_eq!(created["output_price_per_mtok"], 15.0);
    // A sub-cent rate has to survive the fixed-point round trip exactly.
    assert_eq!(created["cache_read_price_per_mtok"], 0.075);
    // Absent prices settle at zero rather than at some implicit default.
    assert_eq!(created["image_price_per_mtok"], 0.0);

    // A slash in the logical ID must survive the round trip, which is the whole
    // reason the resource is addressed by an integer id.
    let fetched = client
        .get(format!("{}/api/v1/models/{model_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(fetched.status(), StatusCode::OK);
    assert_eq!(
        fetched.json::<Value>().await.unwrap()["logical_model_id"],
        "anthropic/claude-sonnet-4-6"
    );

    let patched = client
        .patch(format!("{}/api/v1/models/{model_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({ "enabled": false, "cache_read_price_per_mtok": 0 }))
        .send()
        .await
        .unwrap();
    assert_eq!(patched.status(), StatusCode::OK);
    let patched = patched.json::<Value>().await.unwrap();
    assert_eq!(patched["enabled"], false);
    assert_eq!(patched["cache_read_price_per_mtok"], 0.0);
    // Everything the PATCH left out has to survive untouched.
    assert_eq!(patched["display_name"], "Claude Sonnet 4.6");
    assert_eq!(patched["input_price_per_mtok"], 3.0);
    assert_eq!(patched["cache_write_price_per_mtok"], 3.75);
    assert_eq!(patched["description"], "Balanced Anthropic model.");

    for body in [
        json!({}),
        json!({ "display_name": null }),
        json!({ "input_price_per_mtok": null }),
        json!({ "unknown_field": 1 }),
    ] {
        let invalid = client
            .patch(format!("{}/api/v1/models/{model_id}", process.base_url))
            .header(header::COOKIE, &cookie)
            .json(&body)
            .send()
            .await
            .unwrap();
        assert_eq!(
            invalid.status(),
            StatusCode::BAD_REQUEST,
            "rejected body: {body}"
        );
    }

    let accumulated = client
        .patch(format!("{}/api/v1/models/{model_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({
            "logical_model_id": "m".repeat(257),
            "vendor": "v".repeat(65),
            "input_price_per_mtok": -1.0,
            "output_price_per_mtok": 1_000_000.5,
            "cache_read_price_per_mtok": 0.000_000_1
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(accumulated.status(), StatusCode::BAD_REQUEST);
    let accumulated = accumulated.json::<Value>().await.unwrap();
    let issues = &accumulated["error"]["fields"];
    assert_eq!(accumulated["error"]["code"], "validation_failed");
    assert_eq!(issues["/logical_model_id"]["code"], "too_long");
    assert_eq!(issues["/vendor"]["code"], "too_long");
    assert_eq!(
        issues["/input_price_per_mtok"]["code"],
        "must_be_non_negative"
    );
    assert_eq!(issues["/output_price_per_mtok"]["code"], "out_of_range");
    // Precision the fixed-point column cannot hold is refused rather than
    // rounded down to free.
    assert_eq!(issues["/cache_read_price_per_mtok"]["code"], "invalid");

    let conflict = client
        .post(format!("{}/api/v1/models", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({ "logical_model_id": "anthropic/claude-sonnet-4-6" }))
        .send()
        .await
        .unwrap();
    assert_eq!(conflict.status(), StatusCode::CONFLICT);
    let conflict = conflict.json::<Value>().await.unwrap();
    assert_eq!(conflict["error"]["code"], "model_conflict");
    assert_eq!(
        conflict["error"]["fields"]["/logical_model_id"]["code"],
        "conflict"
    );

    let deleted = client
        .delete(format!("{}/api/v1/models/{model_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(deleted.status(), StatusCode::NO_CONTENT);
    let repeated = client
        .delete(format!("{}/api/v1/models/{model_id}", process.base_url))
        .header(header::COOKIE, &cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(repeated.status(), StatusCode::NOT_FOUND);

    // Deleting restores unconfigured default behaviour, so the same logical ID
    // must be configurable again — but never under the retired row id.
    let reborn = client
        .post(format!("{}/api/v1/models", process.base_url))
        .header(header::COOKIE, &cookie)
        .json(&json!({ "logical_model_id": "anthropic/claude-sonnet-4-6" }))
        .send()
        .await
        .unwrap();
    assert_eq!(reborn.status(), StatusCode::CREATED);
    let reborn = reborn.json::<Value>().await.unwrap();
    assert_ne!(reborn["id"], json!(model_id));

    let list = client
        .get(format!("{}/api/v1/models", process.base_url))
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
        1
    );
}

#[tokio::test]
async fn admin_manages_models_while_an_ordinary_user_sees_none_of_them() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let root_cookie = bootstrap(&process, &client).await;

    let admin_cookie = create_account(&process, &client, &root_cookie, "operator", "admin").await;
    let user_cookie = create_account(&process, &client, &root_cookie, "member", "user").await;

    let created = client
        .post(format!("{}/api/v1/models", process.base_url))
        .header(header::COOKIE, &admin_cookie)
        .json(&json!({
            "logical_model_id": "gpt-5",
            "input_price_per_mtok": 1.25
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(
        created.status(),
        StatusCode::CREATED,
        "runtime configuration is an operator concern"
    );
    let model_id = created.json::<Value>().await.unwrap()["id"]
        .as_i64()
        .unwrap();

    for request in [
        client
            .get(format!("{}/api/v1/models", process.base_url))
            .header(header::COOKIE, &admin_cookie)
            .send(),
        client
            .get(format!("{}/api/v1/models/{model_id}", process.base_url))
            .header(header::COOKIE, &admin_cookie)
            .send(),
    ] {
        assert_eq!(request.await.unwrap().status(), StatusCode::OK);
    }

    let admin_patch = client
        .patch(format!("{}/api/v1/models/{model_id}", process.base_url))
        .header(header::COOKIE, &admin_cookie)
        .json(&json!({ "enabled": false }))
        .send()
        .await
        .unwrap();
    assert_eq!(admin_patch.status(), StatusCode::OK);

    let user_requests = [
        client
            .get(format!("{}/api/v1/models", process.base_url))
            .header(header::COOKIE, &user_cookie)
            .send(),
        client
            .get(format!("{}/api/v1/models/{model_id}", process.base_url))
            .header(header::COOKIE, &user_cookie)
            .send(),
        client
            .post(format!("{}/api/v1/models", process.base_url))
            .header(header::COOKIE, &user_cookie)
            .json(&json!({ "logical_model_id": "blocked" }))
            .send(),
        client
            .patch(format!("{}/api/v1/models/{model_id}", process.base_url))
            .header(header::COOKIE, &user_cookie)
            .json(&json!({ "enabled": true }))
            .send(),
        client
            .delete(format!("{}/api/v1/models/{model_id}", process.base_url))
            .header(header::COOKIE, &user_cookie)
            .send(),
    ];
    for request in user_requests {
        assert_eq!(request.await.unwrap().status(), StatusCode::FORBIDDEN);
    }

    let admin_delete = client
        .delete(format!("{}/api/v1/models/{model_id}", process.base_url))
        .header(header::COOKIE, &admin_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(admin_delete.status(), StatusCode::NO_CONTENT);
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
    session_cookie(response)
}

async fn create_account(
    process: &TestProcess,
    client: &reqwest::Client,
    root_cookie: &str,
    username: &str,
    role: &str,
) -> String {
    let password = format!("{username} password");
    let created = client
        .post(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, root_cookie)
        .json(&json!({
            "username": username,
            "password": password,
            "role": role
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::CREATED);
    let response = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({ "username": username, "password": password }))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    session_cookie(response)
}

fn session_cookie(response: reqwest::Response) -> String {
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

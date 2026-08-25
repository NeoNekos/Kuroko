mod support;

use reqwest::{Method, StatusCode, header};
use serde_json::{Value, json};

use support::process::TestProcess;

#[tokio::test]
async fn item_routes_reject_non_positive_ids_after_authorization() {
    let process = TestProcess::start_http().await;
    let client = reqwest::Client::new();
    let root_cookie = bootstrap(&process, &client).await;

    for resource in ["groups", "users", "access-keys"] {
        for id in [0, -1] {
            for method in [Method::GET, Method::PATCH, Method::DELETE] {
                let url = format!("{}/api/v1/{resource}/{id}", process.base_url);
                let mut request = client
                    .request(method.clone(), url)
                    .header(header::COOKIE, &root_cookie);
                if method == Method::PATCH {
                    request = request.json(&json!({ "enabled": true }));
                }

                assert_invalid_identifier(request.send().await.unwrap()).await;
            }
        }
    }

    let anonymous = client
        .get(format!("{}/api/v1/groups/0", process.base_url))
        .send()
        .await
        .unwrap();
    assert_eq!(anonymous.status(), StatusCode::UNAUTHORIZED);

    let admin_cookie = create_and_login(
        &process,
        &client,
        &root_cookie,
        "admin",
        "admin password",
        "admin",
    )
    .await;
    let forbidden_user = client
        .get(format!("{}/api/v1/users/0", process.base_url))
        .header(header::COOKIE, &admin_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(forbidden_user.status(), StatusCode::FORBIDDEN);

    let member_cookie = create_and_login(
        &process,
        &client,
        &root_cookie,
        "member",
        "member password",
        "user",
    )
    .await;
    let forbidden_group = client
        .delete(format!("{}/api/v1/groups/-1", process.base_url))
        .header(header::COOKIE, &member_cookie)
        .send()
        .await
        .unwrap();
    assert_eq!(forbidden_group.status(), StatusCode::FORBIDDEN);
}

async fn assert_invalid_identifier(response: reqwest::Response) {
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let request_id = response
        .headers()
        .get("x-request-id")
        .expect("error response has x-request-id")
        .to_str()
        .unwrap()
        .to_owned();
    assert_eq!(
        response.json::<Value>().await.unwrap(),
        json!({
            "error": {
                "code": "invalid_request",
                "message": "request could not be parsed",
                "request_id": request_id,
            }
        })
    );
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

async fn create_and_login(
    process: &TestProcess,
    client: &reqwest::Client,
    root_cookie: &str,
    username: &str,
    password: &str,
    role: &str,
) -> String {
    let created = client
        .post(format!("{}/api/v1/users", process.base_url))
        .header(header::COOKIE, root_cookie)
        .json(&json!({
            "username": username,
            "password": password,
            "role": role,
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::CREATED);

    let logged_in = client
        .post(format!("{}/api/v1/session", process.base_url))
        .json(&json!({ "username": username, "password": password }))
        .send()
        .await
        .unwrap();
    assert_eq!(logged_in.status(), StatusCode::OK);
    cookie(&logged_in)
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

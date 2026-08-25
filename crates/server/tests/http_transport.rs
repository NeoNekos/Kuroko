mod support;

use std::{fs, net::TcpStream, time::Duration};

use rcgen::{CertifiedKey, generate_simple_self_signed};
use tempfile::TempDir;

use support::process::{TestProcess, command, unused_port};

#[tokio::test]
async fn real_http_process_serves_health_and_persists_both_databases() {
    let process = TestProcess::start_http().await;
    let response = reqwest::get(format!("{}/health", process.base_url))
        .await
        .unwrap();

    assert_eq!(response.status(), reqwest::StatusCode::OK);
    assert_eq!(
        response.json::<serde_json::Value>().await.unwrap()["status"],
        "ok"
    );
    assert!(process.data_dir.join("control.sqlite").is_file());
    assert!(process.data_dir.join("events.sqlite").is_file());
}

#[tokio::test]
async fn real_rustls_process_completes_a_certificate_validated_handshake() {
    let CertifiedKey { cert, signing_key } =
        generate_simple_self_signed(vec!["localhost".to_owned()]).unwrap();
    let cert_pem = cert.pem();
    let process = TestProcess::start_https(&cert_pem, &signing_key.serialize_pem()).await;
    let certificate = reqwest::Certificate::from_pem(cert_pem.as_bytes()).unwrap();
    let client = reqwest::Client::builder()
        .add_root_certificate(certificate)
        .build()
        .unwrap();

    let response = client
        .get(format!("{}/health", process.base_url))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), reqwest::StatusCode::OK);
}

#[test]
fn invalid_tls_material_prevents_the_process_from_listening() {
    let CertifiedKey {
        cert: first_cert,
        signing_key: first_key,
    } = generate_simple_self_signed(vec!["localhost".to_owned()]).unwrap();
    let CertifiedKey {
        signing_key: second_key,
        ..
    } = generate_simple_self_signed(vec!["localhost".to_owned()]).unwrap();

    for (name, certificate, private_key) in [
        (
            "invalid-certificate",
            "not a certificate".to_owned(),
            first_key.serialize_pem(),
        ),
        (
            "invalid-private-key",
            first_cert.pem(),
            "not a private key".to_owned(),
        ),
        (
            "mismatched-key",
            first_cert.pem(),
            second_key.serialize_pem(),
        ),
    ] {
        assert_tls_startup_fails(name, &certificate, &private_key);
    }
}

fn assert_tls_startup_fails(name: &str, certificate: &str, private_key: &str) {
    let temp = TempDir::new().unwrap();
    let port = unused_port();
    let config_path = temp.path().join("kuroko.toml");
    fs::write(temp.path().join("cert.pem"), certificate).unwrap();
    fs::write(temp.path().join("key.pem"), private_key).unwrap();
    fs::write(
        &config_path,
        format!(
            "listen = \"127.0.0.1:{port}\"\ndata_dir = \"data\"\n\n[tls]\ncertificate = \"cert.pem\"\nprivate_key = \"key.pem\"\n"
        ),
    )
    .unwrap();

    let mut child = command(&config_path).spawn().unwrap();
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    let status = loop {
        if let Some(status) = child.try_wait().unwrap() {
            break status;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "{name} TLS process did not fail before the deadline"
        );
        std::thread::sleep(Duration::from_millis(20));
    };

    assert!(!status.success(), "{name} TLS process exited successfully");
    assert!(
        TcpStream::connect(("127.0.0.1", port)).is_err(),
        "{name} TLS process listened despite invalid material"
    );
}

use axum_server::tls_rustls::RustlsConfig;

use crate::config::TlsConfig;

#[derive(Debug, thiserror::Error)]
pub enum TlsError {
    #[error("failed to load TLS certificate and key: {0}")]
    Load(#[source] std::io::Error),
}

pub async fn load(config: &TlsConfig) -> Result<RustlsConfig, TlsError> {
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
    RustlsConfig::from_pem_file(&config.certificate, &config.private_key)
        .await
        .map_err(TlsError::Load)
}

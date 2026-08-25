use std::io::IsTerminal;

use kuroko::{app, config::Config};

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_ansi(std::io::stdout().is_terminal())
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    let result = match Config::load() {
        Ok(config) => app::run(config).await,
        Err(error) => {
            eprintln!("configuration error: {error}");
            std::process::exit(2);
        }
    };
    if let Err(error) = result {
        tracing::error!(%error, "kuroko stopped with an error");
        std::process::exit(1);
    }
}

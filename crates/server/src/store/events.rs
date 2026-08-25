use std::path::Path;

use sqlx::{SqlitePool, migrate::Migrator};

use super::{StoreError, open_sqlite};

static MIGRATOR: Migrator = sqlx::migrate!("./migrations/events");

pub(super) async fn open(path: &Path) -> Result<SqlitePool, StoreError> {
    open_sqlite("events.sqlite", path, 2, &MIGRATOR).await
}

use std::path::Path;

use sqlx::{SqlitePool, migrate::Migrator};

use super::{StoreError, open_sqlite};

static MIGRATOR: Migrator = sqlx::migrate!("./migrations/control");

pub(super) async fn open(path: &Path) -> Result<SqlitePool, StoreError> {
    open_sqlite("control.sqlite", path, 4, &MIGRATOR).await
}

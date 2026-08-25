use kuroko::store::Stores;
use sqlx::Row;
use tempfile::TempDir;

#[tokio::test]
async fn creates_migrates_and_reopens_both_sqlite_files() {
    let temp = TempDir::new().unwrap();
    assert!(!temp.path().join("control.sqlite").exists());
    assert!(!temp.path().join("events.sqlite").exists());

    let stores = Stores::open(temp.path()).await.unwrap();
    assert!(temp.path().join("control.sqlite").is_file());
    assert!(temp.path().join("events.sqlite").is_file());

    assert_database_settings(&stores.control).await;
    assert_database_settings(&stores.events).await;
    assert_eq!(migration_count(&stores.control).await, 1);
    assert_eq!(migration_count(&stores.events).await, 1);

    let control_tables: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('users', 'groups', 'user_groups', 'admin_sessions', 'settings')",
    )
    .fetch_one(&stores.control)
    .await
    .unwrap();
    assert_eq!(control_tables, 5);

    stores.close().await;

    let reopened = Stores::open(temp.path()).await.unwrap();
    assert_eq!(migration_count(&reopened.control).await, 1);
    assert_eq!(migration_count(&reopened.events).await, 1);
    reopened.close().await;
}

#[tokio::test]
async fn control_database_enforces_root_invariants_without_http_guards() {
    let temp = TempDir::new().unwrap();
    let stores = Stores::open(temp.path()).await.unwrap();
    let pool = &stores.control;

    sqlx::query(
        "INSERT INTO users(username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, created_at_ms, updated_at_ms, deleted_at_ms) VALUES('root', 'hash', 'root', 1, 0, NULL, 100, 100, NULL)",
    )
    .execute(pool)
    .await
    .unwrap();
    sqlx::query(
        "INSERT INTO users(username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, created_at_ms, updated_at_ms, deleted_at_ms) VALUES('member', 'hash', 'user', 1, 0, NULL, 100, 100, NULL)",
    )
    .execute(pool)
    .await
    .unwrap();

    for statement in [
        "UPDATE users SET enabled = 0 WHERE role = 'root'",
        "UPDATE users SET role = 'admin' WHERE role = 'root'",
        "UPDATE users SET deleted_at_ms = 101 WHERE role = 'root'",
        "DELETE FROM users WHERE role = 'root'",
        "UPDATE users SET role = 'root' WHERE username = 'member'",
        "INSERT INTO users(username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, created_at_ms, updated_at_ms, deleted_at_ms) VALUES('second-root', 'hash', 'root', 1, 0, NULL, 100, 100, NULL)",
    ] {
        assert!(
            sqlx::query(statement).execute(pool).await.is_err(),
            "database accepted forbidden Root mutation: {statement}"
        );
    }

    let root: (String, String, bool, Option<i64>) = sqlx::query_as(
        "SELECT username, role, enabled, deleted_at_ms FROM users WHERE role = 'root'",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    assert_eq!(root, ("root".to_owned(), "root".to_owned(), true, None));
    let root_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE role = 'root'")
        .fetch_one(pool)
        .await
        .unwrap();
    assert_eq!(root_count, 1);

    stores.close().await;
}

async fn assert_database_settings(pool: &sqlx::SqlitePool) {
    let row = sqlx::query("PRAGMA journal_mode")
        .fetch_one(pool)
        .await
        .unwrap();
    let journal_mode: String = row.get(0);
    assert_eq!(journal_mode.to_ascii_lowercase(), "wal");

    let foreign_keys: i64 = sqlx::query_scalar("PRAGMA foreign_keys")
        .fetch_one(pool)
        .await
        .unwrap();
    assert_eq!(foreign_keys, 1);
}

async fn migration_count(pool: &sqlx::SqlitePool) -> i64 {
    sqlx::query_scalar("SELECT COUNT(*) FROM _sqlx_migrations WHERE success = 1")
        .fetch_one(pool)
        .await
        .unwrap()
}

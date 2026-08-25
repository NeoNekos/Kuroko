use sqlx::{FromRow, SqlitePool};

#[derive(Debug, Clone, FromRow)]
pub(crate) struct GroupRow {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub enabled: bool,
    pub multiplier_micros: i64,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
}

pub(crate) async fn list_all(pool: &SqlitePool) -> Result<Vec<GroupRow>, sqlx::Error> {
    sqlx::query_as::<_, GroupRow>(
        "SELECT id, name, description, enabled, multiplier_micros, created_at_ms, updated_at_ms FROM groups WHERE deleted_at_ms IS NULL ORDER BY id",
    )
    .fetch_all(pool)
    .await
}

pub(crate) async fn list_for_user(
    pool: &SqlitePool,
    user_id: i64,
) -> Result<Vec<GroupRow>, sqlx::Error> {
    sqlx::query_as::<_, GroupRow>(
        "SELECT g.id, g.name, g.description, g.enabled, g.multiplier_micros, g.created_at_ms, g.updated_at_ms FROM groups g JOIN user_groups ug ON ug.group_id = g.id WHERE ug.user_id = ? AND g.deleted_at_ms IS NULL ORDER BY g.id",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
}

pub(crate) async fn get(pool: &SqlitePool, id: i64) -> Result<Option<GroupRow>, sqlx::Error> {
    sqlx::query_as::<_, GroupRow>(
        "SELECT id, name, description, enabled, multiplier_micros, created_at_ms, updated_at_ms FROM groups WHERE id = ? AND deleted_at_ms IS NULL",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
}

pub(crate) async fn get_for_user(
    pool: &SqlitePool,
    id: i64,
    user_id: i64,
) -> Result<Option<GroupRow>, sqlx::Error> {
    sqlx::query_as::<_, GroupRow>(
        "SELECT g.id, g.name, g.description, g.enabled, g.multiplier_micros, g.created_at_ms, g.updated_at_ms FROM groups g JOIN user_groups ug ON ug.group_id = g.id WHERE g.id = ? AND ug.user_id = ? AND g.deleted_at_ms IS NULL",
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
}

pub(crate) async fn create(
    pool: &SqlitePool,
    name: &str,
    description: &str,
    enabled: bool,
    multiplier_micros: i64,
    now_ms: i64,
) -> Result<GroupRow, sqlx::Error> {
    let result = sqlx::query(
        "INSERT INTO groups(name, description, enabled, multiplier_micros, created_at_ms, updated_at_ms, deleted_at_ms) VALUES(?, ?, ?, ?, ?, ?, NULL)",
    )
    .bind(name)
    .bind(description)
    .bind(enabled)
    .bind(multiplier_micros)
    .bind(now_ms)
    .bind(now_ms)
    .execute(pool)
    .await?;
    Ok(GroupRow {
        id: result.last_insert_rowid(),
        name: name.to_owned(),
        description: description.to_owned(),
        enabled,
        multiplier_micros,
        created_at_ms: now_ms,
        updated_at_ms: now_ms,
    })
}

pub(crate) async fn update(
    pool: &SqlitePool,
    id: i64,
    name: &str,
    description: &str,
    enabled: bool,
    multiplier_micros: i64,
    now_ms: i64,
) -> Result<Option<GroupRow>, sqlx::Error> {
    let result = sqlx::query(
        "UPDATE groups SET name = ?, description = ?, enabled = ?, multiplier_micros = ?, updated_at_ms = ? WHERE id = ? AND deleted_at_ms IS NULL",
    )
    .bind(name)
    .bind(description)
    .bind(enabled)
    .bind(multiplier_micros)
    .bind(now_ms)
    .bind(id)
    .execute(pool)
    .await?;
    if result.rows_affected() == 0 {
        return Ok(None);
    }
    get(pool, id).await
}

pub(crate) async fn soft_delete(
    pool: &SqlitePool,
    id: i64,
    now_ms: i64,
) -> Result<bool, sqlx::Error> {
    let result = sqlx::query(
        "UPDATE groups SET deleted_at_ms = ?, updated_at_ms = ? WHERE id = ? AND deleted_at_ms IS NULL",
    )
    .bind(now_ms)
    .bind(now_ms)
    .bind(id)
    .execute(pool)
    .await?;
    Ok(result.rows_affected() != 0)
}

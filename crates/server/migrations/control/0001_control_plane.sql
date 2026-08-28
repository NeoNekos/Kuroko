CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL CHECK (length(trim(username)) > 0),
    password_hash TEXT,
    role TEXT NOT NULL CHECK (role IN ('root', 'admin', 'user')),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    lifetime_cost_units INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_cost_units >= 0),
    cost_limit_units INTEGER CHECK (cost_limit_units IS NULL OR cost_limit_units >= 0),
    max_concurrency INTEGER CHECK (max_concurrency IS NULL OR max_concurrency > 0),
    created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
    updated_at_ms INTEGER NOT NULL CHECK (updated_at_ms >= created_at_ms),
    deleted_at_ms INTEGER CHECK (deleted_at_ms IS NULL OR deleted_at_ms >= created_at_ms),
    CHECK (deleted_at_ms IS NOT NULL OR (password_hash IS NOT NULL AND length(password_hash) > 0)),
    CHECK (role <> 'root' OR (enabled = 1 AND deleted_at_ms IS NULL))
) STRICT;

CREATE UNIQUE INDEX users_active_username_idx
    ON users (username)
    WHERE deleted_at_ms IS NULL;

CREATE UNIQUE INDEX users_single_root_idx
    ON users (role)
    WHERE role = 'root';

CREATE TRIGGER users_protect_id_update
BEFORE UPDATE OF id ON users
FOR EACH ROW
WHEN NEW.id <> OLD.id
BEGIN
    SELECT RAISE(ABORT, 'user id cannot be changed');
END;

CREATE TRIGGER users_protect_root_promotion
BEFORE UPDATE OF role ON users
FOR EACH ROW
WHEN OLD.role <> 'root' AND NEW.role = 'root'
BEGIN
    SELECT RAISE(ABORT, 'root user can only be created by bootstrap');
END;

CREATE TRIGGER users_protect_delete
BEFORE DELETE ON users
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'users cannot be physically deleted');
END;

CREATE TRIGGER users_protect_root_soft_delete
BEFORE UPDATE OF deleted_at_ms ON users
FOR EACH ROW
WHEN OLD.role = 'root' AND NEW.deleted_at_ms IS NOT NULL
BEGIN
    SELECT RAISE(ABORT, 'root user cannot be soft-deleted');
END;

CREATE TRIGGER users_protect_root_disable
BEFORE UPDATE OF enabled ON users
FOR EACH ROW
WHEN OLD.role = 'root' AND NEW.enabled <> 1
BEGIN
    SELECT RAISE(ABORT, 'root user cannot be disabled');
END;

CREATE TRIGGER users_protect_root_role
BEFORE UPDATE OF role ON users
FOR EACH ROW
WHEN OLD.role = 'root' AND NEW.role <> 'root'
BEGIN
    SELECT RAISE(ABORT, 'root user role cannot be changed');
END;

CREATE TABLE groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    description TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    multiplier_micros INTEGER NOT NULL DEFAULT 1000000
        CHECK (multiplier_micros >= 0 AND multiplier_micros <= 1000000000),
    created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
    updated_at_ms INTEGER NOT NULL CHECK (updated_at_ms >= created_at_ms),
    deleted_at_ms INTEGER CHECK (deleted_at_ms IS NULL OR deleted_at_ms >= created_at_ms)
) STRICT;

CREATE TRIGGER groups_protect_insert
BEFORE INSERT ON groups
FOR EACH ROW
WHEN EXISTS (SELECT 1 FROM groups WHERE id = NEW.id)
BEGIN
    SELECT RAISE(ABORT, 'group insert conflicts with an existing resource');
END;

CREATE TRIGGER groups_protect_id_update
BEFORE UPDATE OF id ON groups
FOR EACH ROW
WHEN NEW.id <> OLD.id
BEGIN
    SELECT RAISE(ABORT, 'group id cannot be changed');
END;

CREATE TRIGGER groups_protect_delete
BEFORE DELETE ON groups
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'groups cannot be physically deleted');
END;

CREATE TABLE user_groups (
    user_id INTEGER NOT NULL REFERENCES users (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    group_id INTEGER NOT NULL REFERENCES groups (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    PRIMARY KEY (user_id, group_id)
) STRICT;

CREATE INDEX user_groups_group_id_idx ON user_groups (group_id);

CREATE TABLE access_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Cleared on soft delete so a tombstone can never authenticate.
    secret TEXT,
    user_id INTEGER NOT NULL REFERENCES users (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    -- References the group itself, never the grant: revoking a grant must not be
    -- blocked by a key that selects it.
    group_id INTEGER NOT NULL REFERENCES groups (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    lifetime_cost_units INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_cost_units >= 0),
    cost_limit_units INTEGER CHECK (cost_limit_units IS NULL OR cost_limit_units >= 0),
    max_concurrency INTEGER CHECK (max_concurrency IS NULL OR max_concurrency > 0),
    expires_at_ms INTEGER CHECK (expires_at_ms IS NULL OR expires_at_ms >= 0),
    last_used_at_ms INTEGER CHECK (last_used_at_ms IS NULL OR last_used_at_ms >= 0),
    created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
    updated_at_ms INTEGER NOT NULL CHECK (updated_at_ms >= created_at_ms),
    deleted_at_ms INTEGER CHECK (deleted_at_ms IS NULL OR deleted_at_ms >= created_at_ms),
    CHECK (deleted_at_ms IS NOT NULL OR (secret IS NOT NULL AND length(secret) > 0))
) STRICT;

CREATE UNIQUE INDEX access_keys_secret_idx
    ON access_keys (secret)
    WHERE secret IS NOT NULL;

CREATE INDEX access_keys_user_id_idx ON access_keys (user_id);
CREATE INDEX access_keys_group_id_idx ON access_keys (group_id);

CREATE TRIGGER access_keys_protect_id_update
BEFORE UPDATE OF id ON access_keys
FOR EACH ROW
WHEN NEW.id <> OLD.id
BEGIN
    SELECT RAISE(ABORT, 'access key id cannot be changed');
END;

CREATE TRIGGER access_keys_protect_owner_update
BEFORE UPDATE OF user_id ON access_keys
FOR EACH ROW
WHEN NEW.user_id <> OLD.user_id
BEGIN
    SELECT RAISE(ABORT, 'access key owner cannot be changed');
END;

CREATE TRIGGER access_keys_protect_delete
BEFORE DELETE ON access_keys
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'access keys cannot be physically deleted');
END;

CREATE TABLE access_key_models (
    access_key_id INTEGER NOT NULL REFERENCES access_keys (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    -- Free-form: a logical model ID has no existence record in this schema.
    logical_model_id TEXT NOT NULL CHECK (length(trim(logical_model_id)) > 0),
    PRIMARY KEY (access_key_id, logical_model_id)
) STRICT;

CREATE TABLE admin_sessions (
    id BLOB PRIMARY KEY NOT NULL CHECK (length(id) = 32),
    user_id INTEGER NOT NULL REFERENCES users (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
    last_seen_at_ms INTEGER NOT NULL CHECK (last_seen_at_ms >= created_at_ms),
    idle_expires_at_ms INTEGER NOT NULL CHECK (idle_expires_at_ms >= last_seen_at_ms),
    absolute_expires_at_ms INTEGER NOT NULL CHECK (absolute_expires_at_ms >= idle_expires_at_ms)
) STRICT;

CREATE INDEX admin_sessions_user_id_idx ON admin_sessions (user_id);
CREATE INDEX admin_sessions_idle_expiry_idx ON admin_sessions (idle_expires_at_ms);
CREATE INDEX admin_sessions_absolute_expiry_idx ON admin_sessions (absolute_expires_at_ms);

CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL CHECK (length(trim(key)) > 0),
    value BLOB NOT NULL
) STRICT;

-- An optional override keyed by logical model ID, not the existence record for
-- that model: an absent row means default pricing and no restriction, while a
-- disabled row refuses the request.
CREATE TABLE models (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    logical_model_id TEXT NOT NULL CHECK (length(trim(logical_model_id)) > 0),
    display_name TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    vendor TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    -- Cost units per 1,000,000 tokens. One cost unit is 1e-6 currency, matching
    -- users.cost_limit_units, so `$3.00 / 1M tokens` is stored as 3000000. The
    -- REST boundary exposes the currency rate as a float and quantizes here.
    input_price_units_per_mtok INTEGER NOT NULL DEFAULT 0
        CHECK (input_price_units_per_mtok BETWEEN 0 AND 1000000000000),
    output_price_units_per_mtok INTEGER NOT NULL DEFAULT 0
        CHECK (output_price_units_per_mtok BETWEEN 0 AND 1000000000000),
    cache_write_price_units_per_mtok INTEGER NOT NULL DEFAULT 0
        CHECK (cache_write_price_units_per_mtok BETWEEN 0 AND 1000000000000),
    cache_read_price_units_per_mtok INTEGER NOT NULL DEFAULT 0
        CHECK (cache_read_price_units_per_mtok BETWEEN 0 AND 1000000000000),
    image_price_units_per_mtok INTEGER NOT NULL DEFAULT 0
        CHECK (image_price_units_per_mtok BETWEEN 0 AND 1000000000000),
    created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
    updated_at_ms INTEGER NOT NULL CHECK (updated_at_ms >= created_at_ms)
) STRICT;

-- Physical deletion is allowed here, so no tombstone means a plain unique index
-- is enough. AUTOINCREMENT still keeps audit-log ids from being reused.
CREATE UNIQUE INDEX models_logical_model_id_idx ON models (logical_model_id);

CREATE TRIGGER models_protect_id_update
BEFORE UPDATE OF id ON models
FOR EACH ROW
WHEN NEW.id <> OLD.id
BEGIN
    SELECT RAISE(ABORT, 'model id cannot be changed');
END;


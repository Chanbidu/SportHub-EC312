-- Add the session version used to revoke existing login sessions.
-- Safe to run again: an existing value is preserved.
SET @zosan_has_session_version = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'users'
      AND column_name = 'session_version'
);

SET @zosan_session_ddl = IF(
    @zosan_has_session_version = 0,
    'ALTER TABLE users ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 1',
    'SELECT ''users.session_version already exists; preserved'' AS migration_status'
);

PREPARE zosan_session_stmt FROM @zosan_session_ddl;
EXECUTE zosan_session_stmt;
DEALLOCATE PREPARE zosan_session_stmt;

SELECT column_name, column_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'users'
  AND column_name = 'session_version';
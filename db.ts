import crypto from 'node:crypto';
import mysql from 'mysql2/promise';

// Managed MySQL-compatible database. The platform supplies DATABASE_URL at runtime.
const connectionString = (process.env.DATABASE_URL || '').trim();
if (!connectionString) {
  console.error('DATABASE_URL is not set. The account database will be unavailable.');
}

const url = new URL(connectionString);
// The managed database refuses unencrypted connections, so TLS is on unless
// the connection string explicitly disables it.
const sslFlag = (url.searchParams.get('sslmode') || url.searchParams.get('ssl') || '').toLowerCase();
const needsTls = sslFlag !== 'disable' && sslFlag !== 'false' && sslFlag !== '0';
const strictTls = sslFlag !== 'required' && sslFlag !== 'true';

// Remove TLS query flags the driver does not understand.
url.searchParams.delete('sslmode');
url.searchParams.delete('ssl');

export const pool = mysql.createPool({
  uri: url.toString(),
  connectionLimit: 5,
  maxIdle: 2,
  idleTimeout: 240_000,
  enableKeepAlive: true,
  waitForConnections: true,
  ...(needsTls ? { ssl: { rejectUnauthorized: strictTls } } : {}),
});

function isConnectionLost(err: unknown): boolean {
  const code = typeof err === 'object' && err !== null ? String((err as { code?: unknown }).code ?? '') : '';
  return code === 'PROTOCOL_CONNECTION_LOST' || code === 'ECONNRESET' || code === 'EPIPE';
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!isConnectionLost(err)) throw err;
    return fn();
  }
}

/** Returns every row of a SELECT. */
export async function dbQuery<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return withRetry(async () => {
    const [rows] = await pool.query(sql, params);
    return rows as T[];
  });
}

/** Returns the first row of a SELECT, or undefined. */
export async function dbGet<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T | undefined> {
  const rows = await dbQuery<T>(sql, params);
  return rows[0];
}

/** Runs an INSERT/UPDATE/DELETE. */
export async function dbRun(
  sql: string,
  params: unknown[] = [],
): Promise<{ affectedRows: number; insertId: number }> {
  return withRetry(async () => {
    const [result] = await pool.query(sql, params);
    const header = result as mysql.ResultSetHeader;
    return { affectedRows: header.affectedRows ?? 0, insertId: header.insertId ?? 0 };
  });
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    username VARCHAR(32) NULL,
    email VARCHAR(254) NULL,
    name VARCHAR(80) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    pin_hash VARCHAR(255) NULL,
    pin_failed_attempts INT NOT NULL DEFAULT 0,
    pin_locked_until BIGINT NULL,
    verified TINYINT NOT NULL DEFAULT 0,
    theme VARCHAR(32) NOT NULL DEFAULT 'oathnet',
    created_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL,
    UNIQUE KEY uq_users_username (username),
    UNIQUE KEY uq_users_email (email)
  )`,
  `CREATE TABLE IF NOT EXISTS pending_email_changes (
    user_id VARCHAR(64) NOT NULL PRIMARY KEY,
    new_email VARCHAR(254) NOT NULL,
    code_hash CHAR(64) NOT NULL,
    expires_at BIGINT NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL,
    KEY idx_pending_email_new_email (new_email),
    CONSTRAINT fk_pending_email_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS verification_codes (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(254) NOT NULL,
    code_hash CHAR(64) NOT NULL,
    expires_at BIGINT NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL,
    KEY idx_vc_email (email)
  )`,
  `CREATE TABLE IF NOT EXISTS watchlist (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    type VARCHAR(16) NOT NULL,
    value VARCHAR(254) NOT NULL,
    last_summary VARCHAR(200) NULL,
    last_status VARCHAR(16) NULL,
    added_at VARCHAR(40) NOT NULL,
    updated_at VARCHAR(40) NOT NULL,
    UNIQUE KEY uq_wl_user_type_value (user_id, type, value),
    KEY idx_wl_user (user_id),
    CONSTRAINT fk_wl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS history (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    type VARCHAR(16) NOT NULL,
    value VARCHAR(254) NOT NULL,
    summary VARCHAR(240) NOT NULL,
    status VARCHAR(16) NOT NULL,
    created_at VARCHAR(40) NOT NULL,
    KEY idx_hist_user (user_id),
    CONSTRAINT fk_hist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
    setting_value TEXT NOT NULL
  )`,
];

function mysqlErrorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code || '')
    : '';
}

async function ensureUserAuthSchema(): Promise<void> {
  const initialColumns = await dbQuery<{ Field: string; Null: string }>('SHOW COLUMNS FROM users');
  const existingColumnNames = new Set(initialColumns.map((column) => column.Field));
  const missingColumns: Array<{ name: string; definition: string }> = [
    { name: 'username', definition: 'VARCHAR(32) NULL AFTER id' },
    { name: 'pin_hash', definition: 'VARCHAR(255) NULL AFTER password_hash' },
    { name: 'pin_failed_attempts', definition: 'INT NOT NULL DEFAULT 0 AFTER pin_hash' },
    { name: 'pin_locked_until', definition: 'BIGINT NULL AFTER pin_failed_attempts' },
  ];

  for (const column of missingColumns) {
    if (existingColumnNames.has(column.name)) continue;
    try {
      await dbRun(`ALTER TABLE users ADD COLUMN ${column.name} ${column.definition}`);
    } catch (error) {
      if (mysqlErrorCode(error) !== 'ER_DUP_FIELDNAME') throw error;
    }
  }

  const emailColumn = initialColumns.find((column) => column.Field === 'email');
  if (emailColumn && emailColumn.Null !== 'YES') {
    await dbRun('ALTER TABLE users MODIFY COLUMN email VARCHAR(254) NULL');
  }

  // Historical email/password accounts keep their primary keys and dependent rows.
  // Their initial username is the old local-part when possible; collisions get a stable suffix.
  const usernames = await dbQuery<{ username: string | null }>(
    'SELECT username FROM users WHERE username IS NOT NULL AND username <> \'\'',
  );
  const used = new Set(usernames.map((row) => String(row.username).toLowerCase()));
  const legacyRows = await dbQuery<{ id: string; email: string | null; name: string | null }>(
    'SELECT id, email, name FROM users WHERE username IS NULL OR username = \'\' ORDER BY created_at, id',
  );

  for (const row of legacyRows) {
    const idSuffix = String(row.id).toLowerCase().replace(/[^a-z0-9]/g, '').slice(-8) || crypto.randomBytes(4).toString('hex');
    const oldLocalPart = row.email?.includes('@') ? row.email.split('@')[0] : '';
    const nameSeed = oldLocalPart || row.name || 'user';
    const base = nameSeed.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
    let candidate = base.length >= 3 ? base : `usr${idSuffix}`;
    if (used.has(candidate)) {
      let counter = 0;
      do {
        const suffix = `_${idSuffix}${counter ? counter.toString(36) : ''}`;
        candidate = `${(base.length >= 3 ? base : 'user').slice(0, 32 - suffix.length)}${suffix}`;
        counter += 1;
      } while (used.has(candidate) && counter < 10_000);
    }

    await dbRun(
      'UPDATE users SET username = ?, verified = 1 WHERE id = ? AND (username IS NULL OR username = \'\')',
      [candidate, row.id],
    );
    used.add(candidate);
  }

  const indexes = await dbQuery<{ Key_name: string }>('SHOW INDEX FROM users');
  const indexNames = new Set(indexes.map((index) => index.Key_name));
  if (!indexNames.has('uq_users_username')) {
    try {
      await dbRun('ALTER TABLE users ADD UNIQUE KEY uq_users_username (username)');
    } catch (error) {
      if (mysqlErrorCode(error) !== 'ER_DUP_KEYNAME') throw error;
    }
  }
}

let schemaReady: Promise<void> | null = null;

/** Creates missing tables and applies the additive username/PIN migration once per process. */
export function initDatabase(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      for (const statement of SCHEMA) {
        await dbRun(statement);
      }
      await ensureUserAuthSchema();
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

/** Returns a persistent signing secret, creating it on first run. */
export async function getOrCreateSessionSecret(): Promise<string> {
  const existing = await dbGet<{ setting_value: string }>(
    'SELECT setting_value FROM app_settings WHERE setting_key = ?',
    ['session_secret'],
  );
  if (existing?.setting_value) return existing.setting_value;
  const secret = crypto.randomBytes(32).toString('hex');
  try {
    await dbRun(
      'INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)',
      ['session_secret', secret],
    );
    return secret;
  } catch {
    const again = await dbGet<{ setting_value: string }>(
      'SELECT setting_value FROM app_settings WHERE setting_key = ?',
      ['session_secret'],
    );
    if (again?.setting_value) return again.setting_value;
    throw new Error('Não foi possível persistir o segredo de sessão.');
  }
}

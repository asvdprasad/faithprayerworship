import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
} from "node:crypto";
import type { Pool, PoolClient } from "pg";

type Manager = { username: string; role: "owner" | "admin"; ownerGroupId?: string };
type CodeRow = {
  group_id: string;
  owner_username: string;
  current_owner: string | null;
  code_digest: string;
  encrypted_code: string;
  version: string;
  created_at: Date;
  expired: boolean;
  rotated: boolean;
};

const SESSION_DAYS = 60;
const CODE_VERSION_PREFIX = "v2:";

function hmac(secret: string, purpose: string, value: string) {
  return createHmac("sha256", secret).update(purpose).update("\0").update(value).digest("hex");
}

function encryptionKey(secret: string) {
  return createHmac("sha256", secret).update("group-access-encryption").digest();
}

function encryptCode(secret: string, code: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

function decryptCode(secret: string, encrypted: string) {
  const parts = encrypted.split(".");
  if (parts.length !== 3) throw new Error("Stored group access code is invalid.");
  const [iv, tag, ciphertext] = parts.map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function lockGroupAccess(client: PoolClient) {
  await client.query("SELECT pg_advisory_xact_lock(706240318)");
}

async function transaction<T>(pool: Pool, action: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    try {
      await lockGroupAccess(client);
      const result = await action(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
}

async function findCode(client: PoolClient, field: "group_id" | "code_digest", value: string) {
  const result = await client.query<CodeRow>(
    `SELECT c.*, u.username AS current_owner,
       c.created_at <= NOW() - INTERVAL '90 days' AS expired
     FROM group_access_codes c
     LEFT JOIN app_users u ON u.owner_group_id = c.group_id AND u.role = 'owner'
     WHERE c.${field} = $1 FOR UPDATE OF c`,
    [value]
  );
  return result.rows[0] ?? null;
}

async function issueCode(client: PoolClient, secret: string, groupId: string, owner: string, rotated: boolean) {
  let code = "";
  let digest = "";
  let reserved = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    code = [randomInt(0, 100000000), randomInt(0, 100000000)]
      .map((part) => part.toString().padStart(8, "0")).join("");
    digest = CODE_VERSION_PREFIX + hmac(secret, "group-access-code", code);
    const result = await client.query(
      "INSERT INTO group_access_code_history (code_digest) VALUES ($1) ON CONFLICT DO NOTHING",
      [digest]
    );
    if (result.rowCount) {
      reserved = true;
      break;
    }
  }
  if (!reserved) throw new Error("Unable to generate a unique group access code.");

  const version = randomUUID();
  const result = await client.query<{ created_at: Date }>(
    `INSERT INTO group_access_codes
       (group_id, owner_username, code_digest, encrypted_code, version, created_at, rotated)
     VALUES ($1, $2, $3, $4, $5, NOW(), $6)
     ON CONFLICT (group_id) DO UPDATE SET
       owner_username = EXCLUDED.owner_username, code_digest = EXCLUDED.code_digest,
       encrypted_code = EXCLUDED.encrypted_code, version = EXCLUDED.version,
       created_at = EXCLUDED.created_at, rotated = EXCLUDED.rotated
     RETURNING created_at`,
    [groupId, owner, digest, encryptCode(secret, code), version, rotated]
  );
  await client.query("DELETE FROM group_access_sessions WHERE group_id = $1", [groupId]);
  return { code, createdAt: result.rows[0].created_at.toISOString(), rotated };
}

export async function manageGroupAccessCode(
  pool: Pool, secret: string, actor: Manager, groupId: string, reset: boolean
) {
  return transaction(pool, async (client) => {
    const manager = await client.query<{ role: string; owner_group_id: string | null }>(
      "SELECT role, owner_group_id FROM app_users WHERE username = $1 FOR SHARE",
      [actor.username]
    );
    const row = manager.rows[0];
    if (!row || row.role !== actor.role ||
        (row.role !== "admin" && (row.role !== "owner" || row.owner_group_id !== groupId || actor.ownerGroupId !== groupId))) {
      throw new Error("You do not have permission to manage this group access code.");
    }
    const owner = await client.query<{ username: string }>(
      "SELECT username FROM app_users WHERE owner_group_id = $1 AND role = 'owner' FOR SHARE",
      [groupId]
    );
    if (!owner.rows[0]) throw new Error("This group must have an Owner before it can have an access code.");
    const existing = await findCode(client, "group_id", groupId);
    if (!existing || reset || existing.expired ||
        !existing.code_digest.startsWith(CODE_VERSION_PREFIX) ||
        existing.owner_username !== owner.rows[0].username) {
      return issueCode(client, secret, groupId, owner.rows[0].username, Boolean(existing));
    }
    return {
      code: decryptCode(secret, existing.encrypted_code),
      createdAt: existing.created_at.toISOString(),
      rotated: existing.rotated,
    };
  });
}

async function countAttempt(client: PoolClient, bucket: string, limit: number) {
  const result = await client.query<{ attempts: number }>(
    `INSERT INTO group_access_attempts (bucket, attempts, window_started_at)
     VALUES ($1, 1, NOW())
     ON CONFLICT (bucket) DO UPDATE SET
       attempts = CASE WHEN group_access_attempts.window_started_at <= NOW() - INTERVAL '15 minutes'
         THEN 1 ELSE group_access_attempts.attempts + 1 END,
       window_started_at = CASE WHEN group_access_attempts.window_started_at <= NOW() - INTERVAL '15 minutes'
         THEN NOW() ELSE group_access_attempts.window_started_at END
     RETURNING attempts`,
    [bucket]
  );
  return result.rows[0].attempts <= limit;
}

export async function redeemGroupAccessCode(pool: Pool, secret: string, input: unknown, clientAddress: string | null) {
  return transaction(pool, async (client) => {
    await client.query("DELETE FROM group_access_attempts WHERE window_started_at <= NOW() - INTERVAL '1 day'");
    const globallyAllowed = await countAttempt(client, "global", 20);
    const clientAllowed = clientAddress
      ? await countAttempt(client, `client:${hmac(secret, "group-access-client", clientAddress)}`, 5)
      : true;
    if (!globallyAllowed || !clientAllowed) return { status: "limited" as const };
    if (typeof input !== "string" || !/^[0-9]{16}$/.test(input)) return { status: "invalid" as const };
    const row = await findCode(client, "code_digest", CODE_VERSION_PREFIX + hmac(secret, "group-access-code", input));
    if (!row || !row.current_owner) return { status: "invalid" as const };
    if (row.expired || row.owner_username !== row.current_owner) {
      await issueCode(client, secret, row.group_id, row.current_owner, true);
      return { status: "invalid" as const };
    }
    const token = randomBytes(32).toString("base64url");
    await client.query("DELETE FROM group_access_sessions WHERE expires_at <= NOW()");
    await client.query(
      `INSERT INTO group_access_sessions (token_digest, group_id, code_version, expires_at)
       VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 day'))`,
      [tokenDigest(token), row.group_id, row.version, SESSION_DAYS]
    );
    return { status: "ok" as const, token };
  });
}

export async function getGroupAccessSession(pool: Pool, secret: string, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return transaction(pool, async (client) => {
    const result = await client.query<{ group_id: string; code_version: string }>(
      `SELECT group_id, code_version FROM group_access_sessions
       WHERE token_digest = $1 AND expires_at > NOW()`,
      [tokenDigest(token)]
    );
    const session = result.rows[0];
    if (!session) return null;
    const row = await findCode(client, "group_id", session.group_id);
    if (!row || !row.current_owner || row.version !== session.code_version) return null;
    if (row.expired || !row.code_digest.startsWith(CODE_VERSION_PREFIX) ||
        row.owner_username !== row.current_owner) {
      await issueCode(client, secret, row.group_id, row.current_owner, true);
      return null;
    }
    return { groupId: row.group_id };
  });
}

export async function revokeGroupAccessSession(pool: Pool, token: string) {
  if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
    await pool.query("DELETE FROM group_access_sessions WHERE token_digest = $1", [tokenDigest(token)]);
  }
}

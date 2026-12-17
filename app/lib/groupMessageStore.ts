import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { countMessageWords, MAX_MESSAGE_BYTES, MAX_MESSAGE_RETENTION_DAYS, MAX_MESSAGE_WORD_LIMIT } from "./groupMessageLimits";
import type { UserRole } from "./roles";

type Actor = { username: string; role: UserRole; groupId: string | null };
type SettingsRow = { word_limit: number; retention_days: number };
type MessageRow = { id: string; author: string; body: string; created_at: Date };

export async function withMessageActor<T>(
  pool: Pool,
  username: string,
  roles: UserRole[],
  callback: (client: PoolClient, actor: Actor) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    try {
      const result = await client.query<{ username: string; role: UserRole; owner_group_id: string | null }>(
        "SELECT username, role, owner_group_id FROM app_users WHERE username = $1 FOR SHARE",
        [username]
      );
      const row = result.rows[0];
      if (!row || !roles.includes(row.role) || (row.role !== "admin" && !row.owner_group_id)) {
        throw new Error("You do not have permission to access these messages.");
      }
      const value = await callback(client, {
        username: row.username, role: row.role, groupId: row.owner_group_id,
      });
      await client.query("COMMIT");
      return value;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
}

async function getSettings(client: PoolClient, lock = false): Promise<SettingsRow> {
  const result = await client.query<SettingsRow>(
    `SELECT word_limit, retention_days FROM group_message_settings WHERE singleton = TRUE${lock ? " FOR SHARE" : ""}`
  );
  if (!result.rows[0]) throw new Error("Message settings are missing; run the message migration.");
  return result.rows[0];
}

export async function getMessageOverview(client: PoolClient, actor: Actor) {
  const settings = await getSettings(client);
  const result = await client.query<{ total: number; unread: number }>(
    `SELECT count(*)::int AS total,
       count(*) FILTER (WHERE r.message_id IS NULL)::int AS unread
     FROM group_messages m
     LEFT JOIN group_message_reads r ON r.message_id = m.id AND r.username = $2
     WHERE m.group_id = $1 AND m.created_at > NOW() - ($3 * INTERVAL '1 day')`,
    [actor.groupId, actor.username, settings.retention_days]
  );
  return {
    total: result.rows[0].total,
    unread: actor.role === "viewer" ? result.rows[0].unread : 0,
    wordLimit: settings.word_limit,
  };
}

export async function postGroupMessage(client: PoolClient, actor: Actor, input: unknown) {
  if (actor.role !== "owner" || !actor.groupId) {
    throw new Error("Only an Owner can post messages to their group.");
  }
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("Enter a message before posting.");
  }
  const body = input.trim();
  const settings = await getSettings(client, true);
  if (countMessageWords(body) > settings.word_limit) {
    throw new Error(`Messages must contain no more than ${settings.word_limit} words.`);
  }
  if (Buffer.byteLength(body, "utf8") > MAX_MESSAGE_BYTES) {
    throw new Error("The message is too large. Reduce its length and try again.");
  }
  await client.query(
    "INSERT INTO group_messages (id, group_id, author, body) VALUES ($1, $2, $3, $4)",
    [randomUUID(), actor.groupId, actor.username, body]
  );
}

export async function listGroupMessages(client: PoolClient, groupId: string | null) {
  const settings = await getSettings(client);
  const result = await client.query<MessageRow>(
    `SELECT id, author, body, created_at FROM group_messages
     WHERE group_id = $1 AND created_at > NOW() - ($2 * INTERVAL '1 day')
     ORDER BY created_at DESC, id DESC`,
    [groupId, settings.retention_days]
  );
  return result.rows.map((row) => ({
    id: row.id, author: row.author, body: row.body, createdAt: row.created_at.toISOString(),
  }));
}

export async function openGroupMessages(client: PoolClient, actor: Actor) {
  const messages = await listGroupMessages(client, actor.groupId);
  if (actor.role === "viewer" && messages.length) {
    await client.query(
      `INSERT INTO group_message_reads (message_id, username)
       SELECT id, $2 FROM group_messages WHERE group_id = $1 AND id = ANY($3::uuid[])
       ON CONFLICT (message_id, username) DO NOTHING`,
      [actor.groupId, actor.username, messages.map((message) => message.id)]
    );
  }
  return messages;
}

export async function getAdminMessageSettings(client: PoolClient) {
  const settings = await getSettings(client);
  const result = await client.query<{ count: number }>(
    "SELECT count(*)::int AS count FROM group_messages WHERE created_at <= NOW() - ($1 * INTERVAL '1 day')",
    [settings.retention_days]
  );
  return {
    wordLimit: settings.word_limit,
    retentionDays: settings.retention_days,
    expiredCount: result.rows[0].count,
  };
}

export async function updateMessageSettings(client: PoolClient, wordLimit: unknown, retentionDays: unknown) {
  if (!Number.isSafeInteger(wordLimit) || typeof wordLimit !== "number" || wordLimit < 1 || wordLimit > MAX_MESSAGE_WORD_LIMIT) {
    throw new Error(`Word limit must be a whole number between 1 and ${MAX_MESSAGE_WORD_LIMIT}.`);
  }
  if (!Number.isSafeInteger(retentionDays) || typeof retentionDays !== "number" || retentionDays < 1 || retentionDays > MAX_MESSAGE_RETENTION_DAYS) {
    throw new Error(`Retention must be a whole number between 1 and ${MAX_MESSAGE_RETENTION_DAYS} days.`);
  }
  const result = await client.query(
    "UPDATE group_message_settings SET word_limit = $1, retention_days = $2 WHERE singleton = TRUE",
    [wordLimit, retentionDays]
  );
  if (!result.rowCount) throw new Error("Message settings are missing; run the message migration.");
}

export async function deleteExpiredMessages(client: PoolClient) {
  const settings = await getSettings(client, true);
  const result = await client.query(
    "DELETE FROM group_messages WHERE created_at <= NOW() - ($1 * INTERVAL '1 day')",
    [settings.retention_days]
  );
  return result.rowCount ?? 0;
}

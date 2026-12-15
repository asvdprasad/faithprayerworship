import nextEnv from "@next/env";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeRole(value) {
  if (value === "admin") return "admin";
  if (value === "owner" || value === "writer" || value === "user") {
    return "owner";
  }
  if (value === "viewer") return "viewer";
  throw new Error("The legacy user data contains an invalid role.");
}

function readLegacyData() {
  const dataDirectory = path.join(process.cwd(), "data");
  const users = JSON.parse(
    fs.readFileSync(path.join(dataDirectory, "users.json"), "utf8")
  );
  const groupData = JSON.parse(
    fs.readFileSync(path.join(dataDirectory, "ownerGroups.json"), "utf8")
  );

  if (!isRecord(users) || !isRecord(groupData) || !Array.isArray(groupData.groups)) {
    throw new Error("Legacy user or Owner Group JSON has an invalid structure.");
  }

  const groups = groupData.groups.map((group) => {
    if (
      !isRecord(group) ||
      typeof group.id !== "string" ||
      typeof group.name !== "string" ||
      !group.name.trim()
    ) {
      throw new Error("Legacy Owner Group data contains an invalid record.");
    }
    return { id: group.id, name: group.name.trim() };
  });
  const groupIds = new Set(groups.map((group) => group.id));
  const normalizedUsers = Object.entries(users).map(([key, value]) => {
    if (
      !isRecord(value) ||
      typeof value.username !== "string" ||
      value.username !== key ||
      typeof value.password !== "string" ||
      !/^scrypt-v1\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(value.password)
    ) {
      throw new Error("Legacy user data contains an invalid account record.");
    }

    const role = normalizeRole(value.role);
    const ownerGroupId =
      typeof value.ownerGroupId === "string" ? value.ownerGroupId : null;
    if (
      (role === "admin" && ownerGroupId !== null) ||
      (role !== "admin" &&
        (!ownerGroupId || !groupIds.has(ownerGroupId)))
    ) {
      throw new Error(
        `The legacy account "${value.username}" has an invalid Owner Group assignment.`
      );
    }

    return {
      username: value.username,
      password: value.password,
      role,
      ownerGroupId,
      youtubeChannelUrl:
        typeof value.youtubeChannelUrl === "string"
          ? value.youtubeChannelUrl
          : null,
    };
  });

  return { groups, users: normalizedUsers };
}

const targetArguments = process.argv.filter((argument) =>
  argument.startsWith("--target=")
);
if (targetArguments.length !== 1) {
  throw new Error("Specify exactly one target: --target=local or --target=production.");
}

const target = targetArguments[0].slice("--target=".length);
if (target !== "local" && target !== "production") {
  throw new Error("The migration target must be local or production.");
}

const connectionString =
  target === "local"
    ? process.env.LOCAL_DATABASE_URL
    : process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    `Set ${target === "local" ? "LOCAL_DATABASE_URL" : "DATABASE_URL"} before importing legacy users.`
  );
}

const { groups, users } = readLegacyData();
const dataDirectory = path.join(process.cwd(), "data");
const schema = fs.readFileSync(
  path.join(dataDirectory, "TableScripts.txt"),
  "utf8"
);
const pool = new Pool({ connectionString, max: 1 });
const client = await pool.connect();

try {
  await client.query(schema);
  await client.query("BEGIN");

  let importedGroups = 0;
  for (const group of groups) {
    const result = await client.query(
      `INSERT INTO owner_groups (id, name)
       VALUES ($1, $2)
       ON CONFLICT (id) DO NOTHING`,
      [group.id, group.name]
    );
    importedGroups += result.rowCount ?? 0;
  }

  let importedUsers = 0;
  for (const user of users) {
    const result = await client.query(
      `INSERT INTO app_users
         (username, password_hash, role, owner_group_id, youtube_channel_url)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (username) DO NOTHING`,
      [
        user.username,
        user.password,
        user.role,
        user.ownerGroupId,
        user.youtubeChannelUrl,
      ]
    );
    importedUsers += result.rowCount ?? 0;
  }

  await client.query("COMMIT");
  console.log(
    `Imported ${importedUsers} user(s) and ${importedGroups} Owner Group(s). Existing records were left unchanged.`
  );
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}

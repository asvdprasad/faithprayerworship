import nextEnv from "@next/env";
import { randomBytes, scrypt } from "node:crypto";
import readline from "node:readline";
import { Pool } from "pg";

nextEnv.loadEnvConfig(process.cwd());

const username = process.argv[2]?.trim();
if (!username || username.startsWith("--")) {
  throw new Error(
    "Usage: npm run db:reset-local-password -- <username>"
  );
}

const connectionString = process.env.LOCAL_DATABASE_URL;
if (!connectionString) {
  throw new Error("LOCAL_DATABASE_URL is not configured.");
}

const databaseUrl = new URL(connectionString);
if (
  !["localhost", "127.0.0.1", "::1", "[::1]"].includes(databaseUrl.hostname)
) {
  throw new Error("Password recovery is restricted to a local database host.");
}

function promptSecret(label) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Run this command in an interactive terminal.");
  }

  readline.emitKeypressEvents(process.stdin);
  const previousRawMode = process.stdin.isRaw;
  process.stdin.setRawMode(true);
  process.stdin.resume();

  return new Promise((resolve, reject) => {
    let value = "";
    process.stdout.write(`${label}: `);

    const cleanup = () => {
      process.stdin.off("keypress", onKeypress);
      process.stdin.setRawMode(previousRawMode);
      process.stdout.write("\n");
    };

    const onKeypress = (character, key = {}) => {
      if (key.ctrl && key.name === "c") {
        cleanup();
        reject(new Error("Password recovery cancelled."));
        return;
      }

      if (key.name === "return" || key.name === "enter") {
        cleanup();
        resolve(value);
        return;
      }

      if (key.name === "backspace") {
        const characters = [...value];
        if (characters.length > 0) {
          characters.pop();
          value = characters.join("");
          process.stdout.write("\b \b");
        }
        return;
      }

      if (character && !key.ctrl && !key.meta) {
        value += character;
        process.stdout.write("*");
      }
    };

    process.stdin.on("keypress", onKeypress);
  });
}

function deriveKey(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(key);
      }
    );
  });
}

const newPassword = await promptSecret("New password");
const confirmation = await promptSecret("Confirm new password");
if (!newPassword.trim() || newPassword !== confirmation) {
  throw new Error("Passwords must be non-empty and match.");
}

const salt = randomBytes(16);
const hash = await deriveKey(newPassword.trim(), salt);
const passwordHash = `scrypt-v1$${salt.toString("hex")}$${hash.toString("hex")}`;
const pool = new Pool({ connectionString, max: 1 });

try {
  const result = await pool.query(
    "UPDATE app_users SET password_hash = $2 WHERE username = $1",
    [username, passwordHash]
  );
  if (result.rowCount !== 1) {
    throw new Error(`No unique account found for "${username}".`);
  }
  console.log(`Local password updated for "${username}".`);
} finally {
  await pool.end();
}

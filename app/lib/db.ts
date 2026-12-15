import "server-only";
import { Pool } from "pg";

const globalForPostgres = globalThis as typeof globalThis & {
  postgresPool?: Pool;
};

export function getDatabase(): Pool {
  const isProduction = process.env.NODE_ENV === "production";
  let connectionString = isProduction
    ? process.env.DATABASE_URL
    : process.env.LOCAL_DATABASE_URL;
  if (isProduction && process.env.PREVIEW_DATABASE_TARGET !== undefined) {
    if (!process.env.VERCEL_ENV) {
      throw new Error("Enable Vercel system environment variables to use PREVIEW_DATABASE_TARGET.");
    }
    if (process.env.VERCEL_ENV === "preview") {
      if (process.env.PREVIEW_DATABASE_TARGET !== "preprod") {
        throw new Error("PREVIEW_DATABASE_TARGET must be set to preprod.");
      }
      connectionString = process.env.PREPROD_DATABASE_URL;
      if (!connectionString?.trim()) {
        throw new Error("PREPROD_DATABASE_URL is not configured for the pre-production preview.");
      }
    }
  }
  if (!connectionString) {
    throw new Error(
      isProduction
        ? "DATABASE_URL is not configured for production."
        : "LOCAL_DATABASE_URL is not configured for local development."
    );
  }

  if (!globalForPostgres.postgresPool) {
    globalForPostgres.postgresPool = new Pool({
      connectionString,
      max: 1,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
  }

  return globalForPostgres.postgresPool;
}
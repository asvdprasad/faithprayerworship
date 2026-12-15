import "server-only";
import { Pool } from "pg";

const globalForPostgres = globalThis as typeof globalThis & {
  postgresPool?: Pool;
};

export function getDatabase(): Pool {
  const isProduction = process.env.NODE_ENV === "production";
  const connectionString = isProduction
    ? process.env.DATABASE_URL
    : process.env.LOCAL_DATABASE_URL;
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
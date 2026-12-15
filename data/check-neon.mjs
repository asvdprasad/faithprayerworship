import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is missing");
}

const sql = neon(process.env.DATABASE_URL);
const result = await sql`SELECT 1 AS connected`;
console.log("Database response:", result[0].connected);
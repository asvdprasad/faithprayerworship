import "server-only";

import fs from "fs";
import path from "path";
import { normalizeChurchUrl } from "./churchUrl";

const settingsPath = path.join(process.cwd(), "data", "churchSettings.json");

export function readChurchUrl(): string {
  const parsed: unknown = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("url" in parsed) ||
    typeof parsed.url !== "string"
  ) {
    throw new Error("My Church settings have an invalid structure.");
  }

  const url = normalizeChurchUrl(parsed.url);
  if (!url) {
    throw new Error("My Church settings contain an invalid URL.");
  }
  return url;
}

export function writeChurchUrl(url: string): void {
  fs.writeFileSync(settingsPath, JSON.stringify({ url }, null, 2) + "\n", "utf8");
}

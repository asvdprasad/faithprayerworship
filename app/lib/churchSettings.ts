import "server-only";

import { getDatabase } from "./db";
import { readChurchUrlFromDatabase, writeChurchUrlToDatabase } from "./churchSettingsStore";

export async function readChurchUrl(): Promise<string> {
  return readChurchUrlFromDatabase(getDatabase());
}

export async function writeChurchUrl(url: string): Promise<void> {
  await writeChurchUrlToDatabase(getDatabase(), url);
}

export const MAX_MESSAGE_WORD_LIMIT = 10000;
export const MAX_MESSAGE_RETENTION_DAYS = 3650;
export const MAX_MESSAGE_BYTES = 262144;

export function countMessageWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

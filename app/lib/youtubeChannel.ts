export function normalizeYouTubeChannelUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    (url.hostname !== "youtube.com" && url.hostname !== "www.youtube.com") ||
    url.port ||
    url.username ||
    url.password ||
    !/^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)\/?$/.test(url.pathname)
  ) {
    return null;
  }

  return url.href;
}

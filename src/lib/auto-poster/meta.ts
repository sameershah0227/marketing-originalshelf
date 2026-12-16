import type { MediaKind } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set in .env.local`);
  return v;
}

async function graphFetch(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      data?.error?.message ||
      data?.error?.error_user_msg ||
      `Meta API error (${res.status})`;
    const code = data?.error?.code ? ` [code ${data.error.code}]` : "";
    throw new Error(msg + code);
  }
  return data;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function publishInstagram(input: {
  mediaKind: MediaKind;
  mediaUrl: string;
  caption: string;
  onStatus?: (msg: string) => void;
}): Promise<{ containerId: string; publishedId: string }> {
  const igUserId = requireEnv("IG_USER_ID");
  const token = requireEnv("META_ACCESS_TOKEN");
  const { mediaKind, mediaUrl, caption, onStatus } = input;

  // 1) Create container
  onStatus?.("Creating Instagram media container...");
  const containerParams = new URLSearchParams();
  containerParams.set("access_token", token);
  containerParams.set("caption", caption);

  if (mediaKind === "photo") {
    containerParams.set("image_url", mediaUrl);
  } else {
    containerParams.set("media_type", "REELS");
    containerParams.set("video_url", mediaUrl);
  }

  const container = await graphFetch(`${GRAPH}/${encodeURIComponent(igUserId)}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: containerParams.toString(),
  });

  const containerId = container?.id;
  if (!containerId) throw new Error("Instagram container creation did not return an id.");

  // 2) For reels/video, poll until FINISHED
  if (mediaKind === "reel") {
    onStatus?.("Processing Instagram Reel container...");
    const maxAttempts = 36; // 36 * 5s = 3 minutes
    for (let i = 0; i < maxAttempts; i++) {
      await sleep(5000);
      const statusUrl = `${GRAPH}/${encodeURIComponent(containerId)}?fields=status_code,status&access_token=${encodeURIComponent(token)}`;
      const status = await graphFetch(statusUrl);
      const code = status?.status_code;
      onStatus?.(`Instagram container status: ${code || "unknown"} (${i + 1}/${maxAttempts})`);
      if (code === "FINISHED") break;
      if (code === "ERROR") {
        throw new Error(`Instagram media processing failed: ${status?.status || "unknown error"}`);
      }
      if (code === "EXPIRED") {
        throw new Error("Instagram media container expired before publishing.");
      }
      if (i === maxAttempts - 1) {
        throw new Error("Timed out waiting for Instagram media processing (3 min).");
      }
    }
  }

  // 3) Publish
  onStatus?.("Publishing to Instagram...");
  const publishParams = new URLSearchParams();
  publishParams.set("creation_id", containerId);
  publishParams.set("access_token", token);

  const published = await graphFetch(
    `${GRAPH}/${encodeURIComponent(igUserId)}/media_publish`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: publishParams.toString(),
    }
  );

  const publishedId = published?.id;
  if (!publishedId) throw new Error("Instagram publish did not return an id.");
  return { containerId, publishedId };
}

export async function publishFacebook(input: {
  mediaKind: MediaKind;
  mediaUrl: string;
  caption: string;
  onStatus?: (msg: string) => void;
}): Promise<{ id: string }> {
  const pageId = requireEnv("FB_PAGE_ID");
  const token = requireEnv("META_ACCESS_TOKEN");
  const { mediaKind, mediaUrl, caption, onStatus } = input;

  if (mediaKind === "photo") {
    onStatus?.("Publishing photo to Facebook Page...");
    const params = new URLSearchParams();
    params.set("url", mediaUrl);
    params.set("caption", caption);
    params.set("access_token", token);
    const data = await graphFetch(`${GRAPH}/${encodeURIComponent(pageId)}/photos`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    if (!data?.id && !data?.post_id) throw new Error("Facebook photo publish did not return an id.");
    return { id: data.post_id || data.id };
  } else {
    onStatus?.("Publishing video to Facebook Page...");
    const params = new URLSearchParams();
    params.set("file_url", mediaUrl);
    params.set("description", caption);
    params.set("access_token", token);
    // For larger videos FB may process async; the API still returns an id.
    const data = await graphFetch(`${GRAPH}/${encodeURIComponent(pageId)}/videos`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    if (!data?.id) throw new Error("Facebook video publish did not return an id.");
    return { id: data.id };
  }
}

import type { GeneratedCaptions, MediaKind, PostType } from "./types";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

function buildPrompt(input: {
  postType: PostType;
  productName: string;
  price?: string;
  notes?: string;
  mediaKind: MediaKind;
}) {
  const { postType, productName, price, notes, mediaKind } = input;
  return `You are a high-converting social media marketer for "Originalshelf", a trusted store selling 100% authentic Korean skincare in Karachi, Pakistan.

Write marketing copy for this post.

Post type: ${postType}
Media: ${mediaKind === "reel" ? "Instagram Reel / video" : "Photo post"}
Product name: ${productName || "(not specified)"}
Price: ${price || "(not specified)"}
Notes/angle: ${notes || "(none)"}

Audience: Karachi, Pakistan skincare buyers.

Rules:
- Sound human, premium, and trustworthy (not spammy).
- Mention "100% authentic Korean skincare" / Originalshelf trust naturally.
- Mention Karachi heat/humidity/dust/freeze when relevant to the product/angle.
- Mention Cash on Delivery (COD) naturally where it fits (especially Facebook/offer posts).
- No medical claims. No fake urgency.
- Keep it specific to the product and angle.

Return ONLY valid JSON with exactly these keys:
{
  "ig_caption": "strong 1-line hook + short readable body + DM/order CTA (Instagram style, line breaks allowed)",
  "fb_caption": "slightly fuller trust-building post for Facebook shoppers + CTA (can mention COD/price/details clearly)",
  "hashtags": "8-12 targeted K-beauty + Karachi/Pakistan hashtags as a single space-separated string"
}`;
}

function extractText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
    .join("\n")
    .trim();
}

function parseJsonObject(text: string): GeneratedCaptions {
  // Strip code fences if present
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  // Try direct parse first
  try {
    const obj = JSON.parse(cleaned);
    return normalize(obj);
  } catch {
    // Fallback: extract first JSON object
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Gemini did not return JSON.");
    const obj = JSON.parse(match[0]);
    return normalize(obj);
  }
}

function normalize(obj: any): GeneratedCaptions {
  const ig = typeof obj?.ig_caption === "string" ? obj.ig_caption.trim() : "";
  const fb = typeof obj?.fb_caption === "string" ? obj.fb_caption.trim() : "";
  const tags = typeof obj?.hashtags === "string" ? obj.hashtags.trim() : "";
  if (!ig || !fb || !tags) {
    throw new Error("Gemini response missing required caption fields.");
  }
  return { ig_caption: ig, fb_caption: fb, hashtags: tags };
}

export async function generateCaptions(input: {
  postType: PostType;
  productName: string;
  price?: string;
  notes?: string;
  mediaKind: MediaKind;
}): Promise<GeneratedCaptions> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in .env.local");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    MODEL
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: buildPrompt(input) }] }],
    generationConfig: {
      temperature: 0.8,
      topP: 0.95,
      maxOutputTokens: 1024,
      responseMimeType: "application/json",
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      data?.error?.message ||
      `Gemini API error (${res.status} ${res.statusText})`;
    throw new Error(msg);
  }

  const text = extractText(data);
  if (!text) throw new Error("Gemini returned an empty response.");
  return parseJsonObject(text);
}

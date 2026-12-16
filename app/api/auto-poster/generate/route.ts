import { NextRequest, NextResponse } from "next/server";
import { generateCaptions } from "@/src/lib/auto-poster/gemini";
import type { MediaKind, PostType } from "@/src/lib/auto-poster/types";

export const runtime = "nodejs";

const POST_TYPES: PostType[] = [
  "New Product Launch",
  "Catchy Hook Reel",
  "Skincare Routine / Tip",
  "Offer / Restock",
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const postType = body?.postType as PostType;
    const productName = String(body?.productName || "").trim();
    const price = String(body?.price || "").trim();
    const notes = String(body?.notes || "").trim();
    const mediaKind: MediaKind = body?.mediaKind === "reel" ? "reel" : "photo";

    if (!POST_TYPES.includes(postType)) {
      return NextResponse.json({ error: "Invalid post type." }, { status: 400 });
    }
    if (!productName) {
      return NextResponse.json({ error: "Product name is required." }, { status: 400 });
    }

    const captions = await generateCaptions({ postType, productName, price, notes, mediaKind });
    return NextResponse.json({ ok: true, captions });
  } catch (err: any) {
    const message = err?.message || "Failed to generate captions.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

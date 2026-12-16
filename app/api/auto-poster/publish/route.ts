import { NextRequest } from "next/server";
import { uploadToCloudinary } from "@/src/lib/auto-poster/cloudinary";
import { publishFacebook, publishInstagram } from "@/src/lib/auto-poster/meta";
import type { MediaKind, PostType } from "@/src/lib/auto-poster/types";

export const runtime = "nodejs";

const POST_TYPES: PostType[] = [
  "New Product Launch",
  "Catchy Hook Reel",
  "Skincare Routine / Tip",
  "Offer / Restock",
];

type LogEvent = {
  type: "log" | "done" | "error";
  step?: string;
  status?: "running" | "ok" | "error" | "info";
  detail?: string;
  results?: Record<string, any>;
  error?: string;
};

function enc(event: LogEvent) {
  return new TextEncoder().encode(JSON.stringify(event) + "\n");
}

export async function POST(req: NextRequest) {
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: LogEvent) => controller.enqueue(enc(event));
      const log = (step: string, status: "running" | "ok" | "error" | "info", detail?: string) =>
        emit({ type: "log", step, status, detail });

      try {
        const form = await req.formData();
        const file = form.get("file");
        const mediaKind = (String(form.get("mediaKind") || "photo") as MediaKind);
        const postType = String(form.get("postType") || "") as PostType;
        const productName = String(form.get("productName") || "").trim();
        const igCaption = String(form.get("igCaption") || "").trim();
        const fbCaption = String(form.get("fbCaption") || "").trim();
        const hashtags = String(form.get("hashtags") || "").trim();
        const postInstagram = String(form.get("postInstagram") || "false") === "true";
        const postFacebook = String(form.get("postFacebook") || "false") === "true";

        const fail = (msg: string) => {
          emit({ type: "error", error: msg });
          controller.close();
        };

        if (!(file instanceof File)) return fail("Please select a photo or video file.");
        if (!POST_TYPES.includes(postType)) return fail("Invalid post type.");
        if (!productName) return fail("Product name is required.");
        if (!postInstagram && !postFacebook) return fail("Select at least one platform (Instagram or Facebook).");
        if (!igCaption && postInstagram) return fail("Instagram caption is empty. Generate or write a caption first.");
        if (!fbCaption && postFacebook) return fail("Facebook caption is empty. Generate or write a caption first.");
        if (mediaKind === "photo" && !file.type.startsWith("image/")) {
          return fail("Selected media kind is Photo but the file is not an image.");
        }
        if (mediaKind === "reel" && !file.type.startsWith("video/")) {
          return fail("Selected media kind is Reel but the file is not a video.");
        }

        const results: Record<string, any> = {};

        // 1) Upload to Cloudinary
        log("upload", "running", `Uploading ${mediaKind} to Cloudinary...`);
        const bytes = Buffer.from(await file.arrayBuffer());
        const upload = await uploadToCloudinary(bytes, file.name || "upload", file.type, mediaKind);
        results.cloudinary = { url: upload.secure_url, public_id: upload.public_id };
        log("upload", "ok", `Uploaded: ${upload.secure_url}`);

        const igFullCaption = [igCaption, hashtags].filter(Boolean).join("\n\n").trim();
        const fbFullCaption = [fbCaption, hashtags].filter(Boolean).join("\n\n").trim();

        // 2) Instagram
        if (postInstagram) {
          log("instagram", "running", `Publishing ${mediaKind} to Instagram...`);
          const ig = await publishInstagram({
            mediaKind,
            mediaUrl: upload.secure_url,
            caption: igFullCaption,
            onStatus: (msg) => log("instagram", "info", msg),
          });
          results.instagram = ig;
          log("instagram", "ok", `Instagram published (id: ${ig.publishedId})`);
        }

        // 3) Facebook
        if (postFacebook) {
          log("facebook", "running", `Publishing ${mediaKind} to Facebook Page...`);
          const fb = await publishFacebook({
            mediaKind,
            mediaUrl: upload.secure_url,
            caption: fbFullCaption,
            onStatus: (msg) => log("facebook", "info", msg),
          });
          results.facebook = fb;
          log("facebook", "ok", `Facebook published (id: ${fb.id})`);
        }

        emit({ type: "done", results });
        controller.close();
      } catch (err: any) {
        const message = err?.message || "Publish failed.";
        emit({ type: "error", error: message, detail: message });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

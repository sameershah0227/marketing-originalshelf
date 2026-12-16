import crypto from "crypto";

export type CloudinaryUploadResult = {
  secure_url: string;
  public_id: string;
  resource_type: string;
};

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set in .env.local`);
  return v;
}

export async function uploadToCloudinary(
  file: Buffer,
  filename: string,
  mimeType: string,
  kind: "photo" | "reel"
): Promise<CloudinaryUploadResult> {
  const cloudName = requireEnv("CLOUDINARY_CLOUD_NAME");
  const apiKey = requireEnv("CLOUDINARY_API_KEY");
  const apiSecret = requireEnv("CLOUDINARY_API_SECRET");

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "originalshelf-auto-poster";
  const resourceType = kind === "reel" ? "video" : "image";

  // Signature must include all signed params (alphabetically) excluding file/api_key/resource_type
  const toSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(toSign).digest("hex");

  const form = new FormData();
  const bytes = new Uint8Array(file);
  const blob = new Blob([bytes], { type: mimeType || "application/octet-stream" });
  form.append("file", blob, filename || (kind === "reel" ? "video.mp4" : "photo.jpg"));
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("signature", signature);

  const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    cloudName
  )}/${resourceType}/upload`;

  const res = await fetch(url, { method: "POST", body: form });
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const msg = data?.error?.message || `Cloudinary upload failed (${res.status})`;
    throw new Error(msg);
  }

  if (!data?.secure_url) throw new Error("Cloudinary did not return a secure_url.");
  return {
    secure_url: data.secure_url as string,
    public_id: data.public_id as string,
    resource_type: data.resource_type as string,
  };
}

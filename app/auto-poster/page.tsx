"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type PostType =
  | "New Product Launch"
  | "Catchy Hook Reel"
  | "Skincare Routine / Tip"
  | "Offer / Restock";

type MediaKind = "photo" | "reel";

type LogEntry = {
  id: string;
  step: string;
  status: "running" | "ok" | "error" | "info";
  detail: string;
  at: string;
};

const POST_TYPES: PostType[] = [
  "New Product Launch",
  "Catchy Hook Reel",
  "Skincare Routine / Tip",
  "Offer / Restock",
];

function now() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function detectKind(file: File | null): MediaKind {
  if (!file) return "photo";
  return file.type.startsWith("video/") ? "reel" : "photo";
}

export default function AutoPosterPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<MediaKind>("photo");
  const [postType, setPostType] = useState<PostType>("New Product Launch");
  const [productName, setProductName] = useState("");
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [postInstagram, setPostInstagram] = useState(true);
  const [postFacebook, setPostFacebook] = useState(true);

  const [igCaption, setIgCaption] = useState("");
  const [fbCaption, setFbCaption] = useState("");
  const [hashtags, setHashtags] = useState("");

  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalSuccess, setGlobalSuccess] = useState<string | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [logs]);

  const canGenerate = !!productName.trim() && !generating && !publishing;
  const canPublish =
    !!file &&
    !!productName.trim() &&
    (postInstagram || postFacebook) &&
    (!postInstagram || !!igCaption.trim()) &&
    (!postFacebook || !!fbCaption.trim()) &&
    !publishing &&
    !generating;

  function pushLog(step: string, status: LogEntry["status"], detail: string) {
    setLogs((prev) => [...prev, { id: uid(), step, status, detail, at: now() }]);
  }

  function resetMessages() {
    setGlobalError(null);
    setGlobalSuccess(null);
  }

  async function handleGenerate() {
    resetMessages();
    if (!productName.trim()) {
      setGlobalError("Product name is required to generate captions.");
      return;
    }
    setGenerating(true);
    pushLog("captions", "running", "Generating AI captions with Gemini...");
    try {
      const res = await fetch("/api/auto-poster/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postType,
          productName,
          price,
          notes,
          mediaKind,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to generate captions.");
      }
      setIgCaption(data.captions.ig_caption || "");
      setFbCaption(data.captions.fb_caption || "");
      setHashtags(data.captions.hashtags || "");
      pushLog("captions", "ok", "Captions generated. Review and edit before publishing.");
    } catch (e: any) {
      const msg = e?.message || "Caption generation failed.";
      setGlobalError(msg);
      pushLog("captions", "error", msg);
    } finally {
      setGenerating(false);
    }
  }

  async function handlePublish() {
    resetMessages();
    if (!file) {
      setGlobalError("Please select a photo or reel file.");
      return;
    }
    if (!productName.trim()) {
      setGlobalError("Product name is required.");
      return;
    }
    if (!postInstagram && !postFacebook) {
      setGlobalError("Select at least one platform.");
      return;
    }
    if (postInstagram && !igCaption.trim()) {
      setGlobalError("Instagram caption is empty. Generate or write one first.");
      return;
    }
    if (postFacebook && !fbCaption.trim()) {
      setGlobalError("Facebook caption is empty. Generate or write one first.");
      return;
    }

    setPublishing(true);
    setLogs([]);
    pushLog("start", "info", `Starting publish (${mediaKind}) for "${productName}"...`);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("mediaKind", mediaKind);
      form.append("postType", postType);
      form.append("productName", productName);
      form.append("price", price);
      form.append("notes", notes);
      form.append("igCaption", igCaption);
      form.append("fbCaption", fbCaption);
      form.append("hashtags", hashtags);
      form.append("postInstagram", String(postInstagram));
      form.append("postFacebook", String(postFacebook));

      const res = await fetch("/api/auto-poster/publish", { method: "POST", body: form });

      if (!res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "No response stream from server.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let sawDone = false;
      let sawError: string | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const evt = JSON.parse(trimmed);
            if (evt.type === "log") {
              pushLog(evt.step || "log", evt.status || "info", evt.detail || "");
            } else if (evt.type === "done") {
              sawDone = true;
              pushLog("done", "ok", "Published successfully.");
            } else if (evt.type === "error") {
              sawError = evt.error || "Publish failed.";
              pushLog(evt.step || "error", "error", evt.error || "Publish failed.");
            }
          } catch {
            // ignore malformed line
          }
        }
      }

      if (sawError) {
        setGlobalError(sawError);
      } else if (sawDone) {
        setGlobalSuccess("Published successfully. Check the logs for platform IDs.");
      } else if (!res.ok) {
        setGlobalError("Publish failed. Check logs.");
      } else {
        setGlobalSuccess("Publish finished.");
      }
    } catch (e: any) {
      const msg = e?.message || "Publish failed.";
      setGlobalError(msg);
      pushLog("error", "error", msg);
    } finally {
      setPublishing(false);
    }
  }

  const statusColor = (s: LogEntry["status"]) => {
    if (s === "ok") return "text-[#77dfad]";
    if (s === "error") return "text-[#ff8589]";
    if (s === "running") return "text-[#ffc46b]";
    return "text-white/60";
  };

  const statusDot = (s: LogEntry["status"]) => {
    if (s === "ok") return "bg-[#77dfad]";
    if (s === "error") return "bg-[#ff8589]";
    if (s === "running") return "bg-[#ffc46b] animate-pulse";
    return "bg-white/30";
  };

  return (
    <main className="min-h-screen text-white" style={{ background: "#171316" }}>
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px 500px at 15% -10%, rgba(255,107,138,0.18), transparent 60%), radial-gradient(700px 420px at 85% 0%, rgba(255,196,107,0.10), transparent 60%), linear-gradient(180deg, #1d171a 0%, #171316 100%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">
              Originalshelf / Karachi
            </p>
            <h1
              className="mt-2 text-[clamp(26px,3vw,38px)] font-semibold leading-[1.04]"
              style={{ letterSpacing: "-0.035em" }}
            >
              Auto-Poster
            </h1>
            <p className="mt-2 max-w-2xl text-[13px] leading-6 text-white/60">
              Upload a photo or reel, generate Karachi-ready Korean skincare captions, and publish to
              Instagram &amp; Facebook from one place.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-white/45">
            <span className="inline-block h-2 w-2 rounded-full bg-[#77dfad]" />
            Local tool · localhost
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          {/* Left: form */}
          <section
            className="rounded-[26px] border p-5 sm:p-6"
            style={{
              background: "rgba(255,255,255,0.065)",
              borderColor: "rgba(255,255,255,0.09)",
              backdropFilter: "blur(18px)",
            }}
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Post details</h2>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
                {mediaKind === "reel" ? "Reel / MP4" : "Photo / JPEG"}
              </span>
            </div>

            <div className="space-y-4">
              {/* File upload */}
              <div>
                <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">
                  Media file (Photo JPEG or Reel MP4)
                </label>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <label
                    className="flex min-h-[140px] flex-1 cursor-pointer flex-col items-center justify-center rounded-[18px] border border-dashed px-4 py-5 text-center transition hover:bg-white/[0.04]"
                    style={{ borderColor: "rgba(255,255,255,0.16)", background: "rgba(0,0,0,0.18)" }}
                  >
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setFile(f);
                        setMediaKind(detectKind(f));
                      }}
                    />
                    <span className="text-[13px] font-medium text-white/80">
                      {file ? file.name : "Click to upload photo or reel"}
                    </span>
                    <span className="mt-1 text-[11px] text-white/40">
                      JPEG/PNG/WEBP or MP4/MOV
                    </span>
                  </label>

                  {previewUrl && (
                    <div
                      className="relative h-[140px] w-full overflow-hidden rounded-[18px] border sm:w-[140px]"
                      style={{ borderColor: "rgba(255,255,255,0.1)", background: "rgba(0,0,0,0.25)" }}
                    >
                      {mediaKind === "reel" ? (
                        <video src={previewUrl} className="h-full w-full object-cover" controls />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={previewUrl} alt="Preview" className="h-full w-full object-cover" />
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Post type">
                  <select
                    value={postType}
                    onChange={(e) => setPostType(e.target.value as PostType)}
                    className="w-full rounded-[11px] border px-3 py-[10px] text-[13px] text-white outline-none ring-0 focus:border-[#ff6b8a]/60"
                    style={{ background: "rgba(0,0,0,0.2)", borderColor: "rgba(255,255,255,0.1)" }}
                  >
                    {POST_TYPES.map((t) => (
                      <option key={t} value={t} style={{ background: "#1d171a" }}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Media kind">
                  <div className="flex gap-2">
                    {(["photo", "reel"] as MediaKind[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setMediaKind(k)}
                        className="rounded-[11px] border px-3 py-[10px] text-[13px] transition"
                        style={{
                          background: mediaKind === k ? "rgba(255,107,138,0.16)" : "rgba(0,0,0,0.2)",
                          borderColor: mediaKind === k ? "rgba(255,107,138,0.45)" : "rgba(255,255,255,0.1)",
                          color: mediaKind === k ? "#ffb3c4" : "rgba(255,255,255,0.72)",
                        }}
                      >
                        {k === "photo" ? "Photo" : "Reel (Video)"}
                      </button>
                    ))}
                  </div>
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Product name *">
                  <input
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="e.g. COSRX Snail Mucin Essence"
                    className="w-full rounded-[11px] border px-3 py-[10px] text-[13px] text-white placeholder:text-white/25 outline-none focus:border-[#ff6b8a]/60"
                    style={{ background: "rgba(0,0,0,0.2)", borderColor: "rgba(255,255,255,0.1)" }}
                  />
                </Field>
                <Field label="Price (optional)">
                  <input
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="e.g. Rs. 4,850"
                    className="w-full rounded-[11px] border px-3 py-[10px] text-[13px] text-white placeholder:text-white/25 outline-none focus:border-[#ff6b8a]/60"
                    style={{ background: "rgba(0,0,0,0.2)", borderColor: "rgba(255,255,255,0.1)" }}
                  />
                </Field>
              </div>

              <Field label="1-line notes / angle">
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Lightweight for Karachi humidity, great for glass-skin routine, COD available"
                  className="w-full rounded-[11px] border px-3 py-[10px] text-[13px] text-white placeholder:text-white/25 outline-none focus:border-[#ff6b8a]/60"
                  style={{ background: "rgba(0,0,0,0.2)", borderColor: "rgba(255,255,255,0.1)" }}
                />
              </Field>

              <div>
                <p className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">
                  Post to
                </p>
                <div className="flex flex-wrap gap-3">
                  <label className="flex items-center gap-2 text-[13px] text-white/80">
                    <input
                      type="checkbox"
                      checked={postInstagram}
                      onChange={(e) => setPostInstagram(e.target.checked)}
                      className="h-4 w-4 accent-[#ff6b8a]"
                    />
                    Instagram ({mediaKind === "reel" ? "Reel" : "Photo"})
                  </label>
                  <label className="flex items-center gap-2 text-[13px] text-white/80">
                    <input
                      type="checkbox"
                      checked={postFacebook}
                      onChange={(e) => setPostFacebook(e.target.checked)}
                      className="h-4 w-4 accent-[#ff6b8a]"
                    />
                    Facebook Page
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={!canGenerate}
                  className="rounded-[12px] border px-4 py-[10px] text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45"
                  style={{
                    background: "rgba(255,255,255,0.07)",
                    borderColor: "rgba(255,255,255,0.12)",
                    color: "rgba(255,255,255,0.9)",
                  }}
                >
                  {generating ? "Generating..." : "Generate AI Captions"}
                </button>
                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={!canPublish}
                  className="rounded-[12px] px-4 py-[10px] text-[13px] font-semibold text-[#2b0a13] transition disabled:cursor-not-allowed disabled:opacity-45"
                  style={{ background: "#ff6b8a" }}
                >
                  {publishing ? "Publishing..." : "Publish Now"}
                </button>
              </div>

              {globalError && (
                <div className="rounded-[12px] border border-[#ff8589]/30 bg-[#ff8589]/10 px-3 py-2 text-[12px] text-[#ffb3b5]">
                  {globalError}
                </div>
              )}
              {globalSuccess && (
                <div className="rounded-[12px] border border-[#77dfad]/30 bg-[#77dfad]/10 px-3 py-2 text-[12px] text-[#b7f0d4]">
                  {globalSuccess}
                </div>
              )}
            </div>
          </section>

          {/* Right: captions + logs */}
          <div className="space-y-5">
            <section
              className="rounded-[26px] border p-5 sm:p-6"
              style={{
                background: "rgba(255,255,255,0.065)",
                borderColor: "rgba(255,255,255,0.09)",
                backdropFilter: "blur(18px)",
              }}
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em]">AI captions</h2>
                  <p className="mt-1 text-[11px] text-white/45">Generate, then review/edit before posting.</p>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">
                  Gemini
                </span>
              </div>

              <div className="space-y-4">
                <Field label="Instagram caption (photo/reel)">
                  <textarea
                    value={igCaption}
                    onChange={(e) => setIgCaption(e.target.value)}
                    rows={6}
                    placeholder="Instagram caption will appear here..."
                    className="w-full rounded-[11px] border px-3 py-[10px] text-[13px] leading-6 text-white placeholder:text-white/25 outline-none focus:border-[#ff6b8a]/60"
                    style={{ background: "rgba(0,0,0,0.2)", borderColor: "rgba(255,255,255,0.1)" }}
                  />
                </Field>
                <Field label="Facebook caption">
                  <textarea
                    value={fbCaption}
                    onChange={(e) => setFbCaption(e.target.value)}
                    rows={6}
                    placeholder="Facebook caption will appear here..."
                    className="w-full rounded-[11px] border px-3 py-[10px] text-[13px] leading-6 text-white placeholder:text-white/25 outline-none focus:border-[#ff6b8a]/60"
                    style={{ background: "rgba(0,0,0,0.2)", borderColor: "rgba(255,255,255,0.1)" }}
                  />
                </Field>
                <Field label="Hashtags (appended to both)">
                  <textarea
                    value={hashtags}
                    onChange={(e) => setHashtags(e.target.value)}
                    rows={2}
                    placeholder="#Originalshelf #KoreanSkincarePakistan ..."
                    className="w-full rounded-[11px] border px-3 py-[10px] text-[13px] leading-6 text-white placeholder:text-white/25 outline-none focus:border-[#ff6b8a]/60"
                    style={{ background: "rgba(0,0,0,0.2)", borderColor: "rgba(255,255,255,0.1)" }}
                  />
                </Field>
              </div>
            </section>

            <section
              className="rounded-[26px] border p-5 sm:p-6"
              style={{
                background: "rgba(255,255,255,0.065)",
                borderColor: "rgba(255,255,255,0.09)",
                backdropFilter: "blur(18px)",
              }}
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Live status</h2>
                  <p className="mt-1 text-[11px] text-white/45">
                    Uploading &rarr; Generating Captions &rarr; Processing Meta Container &rarr; Published
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  className="text-[11px] text-white/40 underline decoration-white/20 underline-offset-2 hover:text-white/70"
                >
                  Clear
                </button>
              </div>

              <div
                className="max-h-[320px] min-h-[160px] overflow-auto rounded-[16px] border p-3"
                style={{ background: "rgba(0,0,0,0.22)", borderColor: "rgba(255,255,255,0.07)" }}
              >
                {logs.length === 0 ? (
                  <p className="text-[12px] text-white/35">No activity yet. Generate captions or publish to see logs.</p>
                ) : (
                  <ul className="space-y-2">
                    {logs.map((l) => (
                      <li key={l.id} className="flex gap-3 text-[12px] leading-5">
                        <span className={`mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full ${statusDot(l.status)}`} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-medium text-white/75">{l.step}</span>
                            <span className={`text-[11px] ${statusColor(l.status)}`}>{l.status}</span>
                            <span className="text-[10px] text-white/25">{l.at}</span>
                          </div>
                          <p className="break-words text-white/60">{l.detail}</p>
                        </div>
                      </li>
                    ))}
                    <div ref={logEndRef} />
                  </ul>
                )}
              </div>
            </section>
          </div>
        </div>

        <footer className="mt-6 pb-2 text-[11px] text-white/30">
          Originalshelf Auto-Poster · Uses Cloudinary + Gemini + Meta Graph API. Keep tokens in <code className="text-white/45">.env.local</code>.
        </footer>
      </div>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">{label}</span>
      {children}
    </label>
  );
}

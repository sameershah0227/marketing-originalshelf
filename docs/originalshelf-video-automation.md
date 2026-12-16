# Originalshelf Video Automation (Free/Low-Cost)

Goal: create AI/product videos, drop them once into a queue, and auto-post to Instagram (Reel + Story), Facebook, and WhatsApp (with caption handoff) with AI-generated captions.

## What I can/can't do from here
- I **can**: prepare templates, prompts, and exact setup steps in this repo.
- I **can't**: log into your Google/Make/Meta/Cloudinary/WhatsApp accounts or create resources inside them. You (or someone with access) needs to do the account connections once using the steps below.

## 1) Google Sheet (queue)

Create a Google Sheet named exactly:

`Originalshelf Video Queue`

Row 1 headers (exact, A1:G1):

| Video_URL | Product_Name | Karachi_Angle | Status | Reel_Caption | Story_Text | WhatsApp_Caption |
|---|---|---|---|---|---|---|

- `Video_URL`: public direct `.mp4` URL (example: Cloudinary direct file URL)
- `Product_Name`: e.g. `COSRX Snail Mucin Essence`
- `Karachi_Angle`: e.g. `Lightweight hydration for Karachi humidity, 100% authentic Korean stock, COD in Karachi`
- `Status`: leave blank for new rows; automation sets to `Posted` (or `Processing` then `Posted`)
- `Reel_Caption`: auto-filled by AI
- `Story_Text`: auto-filled by AI (Instagram Story API does not accept a caption field)
- `WhatsApp_Caption`: auto-filled by AI

Template CSV in this repo: `marketing/Originalshelf-Video-Queue-template.csv` (import into Google Sheets).

## 2) Free video creation workflow (recommended)

High-quality + sustainable free workflow:
1. **Make the video**
   - **CapCut (free, desktop/mobile):** main editor (templates, auto-captions, transitions, TTS).
   - **AI clips (optional, free credits):** Kling AI / Luma Dream Machine for short B-roll or aesthetic shots; then assemble in CapCut.
   - Format for auto-posting: **9:16 vertical, MP4 (H.264/AAC)**.
2. **Export** final MP4.
3. **Upload to Cloudinary (free tier)**
   - Get a public direct MP4 URL (looks like `https://res.cloudinary.com/<cloud>/video/upload/.../file.mp4`).
4. **Add a row** in the Google Sheet with `Video_URL`, `Product_Name`, `Karachi_Angle`, leave `Status` blank.

Tips for Karachi/Korean-skincare content:
- Hook in first 2 seconds (humidity, sweat-proof, glass skin, COD in Karachi).
- Show product texture + authenticity (sealed/label) + simple routine.
- Keep claims cosmetic (no medical claims).

## 3) Make.com scenario (one upload -> everywhere)

Create a Make scenario named `Originalshelf Auto-Post`.

### Modules (in order)
1. **Google Sheets > Watch New Rows** (or Search Rows on schedule)
   - Spreadsheet: `Originalshelf Video Queue`
   - Filter: `Status` is empty AND `Video_URL` is not empty

2. **HTTP > Make a request** (Gemini or Groq free tier) to generate copy
   - Use the prompt below.
   - Parse JSON response.

3. **Google Sheets > Update a Row**
   - Fill `Reel_Caption`, `Story_Text`, `WhatsApp_Caption`
   - Set `Status` = `Processing`

4. **Instagram for Business (Graph API) > Create a Reel**
   - Video URL: `Video_URL`
   - Caption: `Reel_Caption` + space + `hashtags` (from AI response)

5. **Instagram for Business > Create a Story** (video)
   - Video URL: `Video_URL`
   - No caption field (use `Story_Text` as on-screen text in the video itself)

6. **Facebook Pages > Create a Page post (video)**
   - Page: your Originalshelf page
   - Video URL: `Video_URL`
   - Message: `Reel_Caption` + hashtags

7. **WhatsApp handoff (free/simple)**
   - **Telegram Bot / Email / Slack > Send a message** to yourself with:
     - `Video_URL`
     - `WhatsApp_Caption`
   - This gives 1-tap manual posting to WhatsApp Channel/Status (see limits below).

8. **Google Sheets > Update a Row**
   - Set `Status` = `Posted`

### Schedule
- Run every 15–60 minutes, or once daily at your posting time.

## 4) AI caption prompt (copy into Make)

```text
You are a social media copywriter for Originalshelf, a store selling 100% authentic Korean skincare in Karachi, Pakistan.
Write short, high-converting copy. No medical claims. Use natural Karachi-friendly Urdu/English mix.
Product: {{Product_Name}}
Karachi angle: {{Karachi_Angle}}

Return ONLY valid JSON:
{
  "reel_caption": "max 2200 chars, hook + benefit + trust + CTA (DM/order/COD Karachi), include emojis sparingly",
  "story_text": "very short overlay text (max 120 chars) for IG story",
  "whatsapp_caption": "short WhatsApp-friendly message with CTA and link placeholder [ORDER_LINK]",
  "hashtags": "#Originalshelf #KoreanSkincarePakistan #KarachiSkincare #AuthenticKoreanSkincare #CODKarachi plus 5-10 relevant product tags"
}
```

## 5) Account/setup prerequisites (one-time)

- **Cloudinary:** free account; upload videos; ensure link is public/direct `.mp4`.
- **Meta/Instagram/Facebook:** Instagram must be a **Business/Creator** account linked to a **Facebook Page** you manage. Connect both in Make.
- **Make.com:** free account; connect Google Sheets + Facebook/Instagram modules.
- **Gemini API (free tier):** get an API key from Google AI Studio and call via Make HTTP module (or use Groq free tier).

## 6) WhatsApp reality check (important)

- **WhatsApp Channel** and personal **WhatsApp Status/Story** are not reliably supported by official Make/Meta posting APIs for full automation.
- What *can* be automated officially: **WhatsApp Business Cloud API** messages (templates/session messages) to opted-in customers/numbers - different from Channel/Status.
- Recommended free setup: auto-post FB + IG; send yourself an auto-prepared WhatsApp caption+link for quick manual post to Channel/Status.

## 7) Quick checklist

- [ ] Google Sheet created with exact headers
- [ ] Cloudinary account ready (public mp4 links)
- [ ] IG Business/Creator linked to FB Page
- [ ] Make scenario built and tested with one row
- [ ] Gemini/Groq API key added in Make
- [ ] WhatsApp handoff message route set (Telegram/Email)

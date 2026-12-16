# Originalshelf Marketing (Auto-Poster)

Separate local marketing tool for **Originalshelf** (Karachi, Pakistan). This is **not** part of the webstore.

It includes:
- **Auto-Poster web app** (`/auto-poster`): upload photo/reel, generate AI captions, publish to Instagram + Facebook.
- **Video queue template** for the Make.com workflow: `marketing/Originalshelf-Video-Queue-template.csv`
- **Automation guide** (Make + Google Sheets + Meta + WhatsApp handoff): `docs/originalshelf-video-automation.md`

## Auto-Poster (local web app)

### 1) Prerequisites
- Node.js 18+ (Node 20 recommended)
- Cloudinary account (free tier)
- Google Gemini API key
- Facebook Page connected to an Instagram Business/Creator account
- Meta access token with publish permissions

### 2) Install
```bash
npm install
```

### 3) Configure environment
Copy `.env.example` to `.env.local` and fill values:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.8-flash

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

META_ACCESS_TOKEN=your_meta_access_token
IG_USER_ID=your_instagram_business_account_id
FB_PAGE_ID=your_facebook_page_id
```

> `.env.local` is git-ignored. Never commit real tokens.

### 4) Run
```bash
npm run dev
```
Open: http://localhost:3000/auto-poster

### 5) Use
1. Upload a photo (JPEG/PNG/WEBP) or reel (MP4/MOV).
2. Pick post type, enter product name/price/notes.
3. Choose Instagram and/or Facebook Page.
4. Click **Generate AI Captions** (Gemini) -> review/edit.
5. Click **Publish Now**.

Live logs show: upload -> caption generation -> Meta container processing -> published.

### Publishing behavior
- **Instagram Photo**: create container (`image_url` + caption) -> publish.
- **Instagram Reel**: create container (`media_type=REELS`, `video_url`, caption) -> poll status every 5s until `FINISHED` (3 min timeout) -> publish.
- **Facebook Page Photo**: `/{FB_PAGE_ID}/photos`
- **Facebook Page Video**: `/{FB_PAGE_ID}/videos`

## Notes
- Keep this folder separate from the webstore repo.
- Review AI captions before publishing (prices/claims/offers).
- WhatsApp Channel/Status full auto-posting is not reliably available via official APIs; see `docs/originalshelf-video-automation.md` for the recommended handoff workflow.

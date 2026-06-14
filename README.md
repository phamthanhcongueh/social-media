# Social Media AI — Viral Reels Generator

A tool that helps create viral short-form videos by analyzing competitor content across **Instagram, TikTok, and Facebook**. It scrapes competitors' recent videos, ranks the most viral ones, analyzes them with AI (video understanding + content breakdown), and generates new adapted video concepts for your brand.

## How it works

1. **Scrape** — pulls recent reels/videos from the creators you track (per platform via Apify)
2. **Rank** — filters by date and keeps the top-K most viewed
3. **Analyze** — downloads each video and analyzes it with Google Gemini (concept, hook, retention, script)
4. **Generate** — Claude turns the analysis into new adapted concepts for your brand
5. **Browse** — results are saved and viewable with thumbnails, analysis, and concepts

## Setup

### 1. Install dependencies

```bash
cd app
npm install
```

### 2. Add your API keys

Copy the example env file and fill in **your own** keys:

```bash
cp .env.example .env
```

| Key | Used for | Get it at |
|-----|----------|-----------|
| `APIFY_API_TOKEN` | Scraping Instagram / TikTok / Facebook | https://console.apify.com/account/integrations |
| `GEMINI_API_KEY` | Video analysis | https://aistudio.google.com/apikey |
| `ANTHROPIC_API_KEY` | New concept generation | https://console.anthropic.com/settings/keys |

> The `.env` file is git-ignored — your keys never get committed.

### 3. Run

```bash
cd app
npm run dev
# open http://localhost:3000
```

## Usage

1. **Creators** — add competitor accounts. Pick the platform:
   - Instagram / TikTok → enter the username (without `@`)
   - Facebook → paste the full page URL (e.g. `https://www.facebook.com/SomePage/`)
2. **Configs** — create a config tied to a creator category, with your analysis & concept-generation prompts
3. **Run Pipeline** — pick a config, set parameters (max videos, top-K, days), and run

## Tech stack

- Next.js 16 (App Router) + TypeScript + Tailwind + shadcn/ui
- CSV files for storage (in `data/`)
- Apify (scraping) · Google Gemini (video analysis) · Anthropic Claude (concept generation)

## Notes

- **Apify is paid per result** — scraping bills your Apify account. TikTok video download and Facebook reels each have small per-item costs.
- **Facebook** exposes view counts only (no likes/comments, no follower count) — ranking still works on views.

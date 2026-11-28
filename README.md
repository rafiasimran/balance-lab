# Balance Lab — 28-Day Digital Balance Research Tracker

A bilingual (English/Urdu) research tracker for a 28-day digital balance practice pilot with mothers. Participants complete daily check-ins, weekly reviews, and baseline/final surveys. Built for deployment on Vercel with a PostgreSQL backend.

## Features

- **Participant login** via unique code + 6-digit PIN (rate-limited, hashed)
- **28-day guided practice** with daily check-ins (~1 minute each)
- **Weekly reviews** and final reflection surveys
- **Bilingual UI** — English with Urdu support (Noto Nastaliq Urdu, RTL)
- **Researcher dashboard** with participant management, CSV export, and per-participant drill-down
- **Mobile-first** responsive design
- **Optional Google OAuth** sign-in (can be enabled via env var)

## Tech Stack

- **Backend:** Python FastAPI (deployed as Vercel serverless function)
- **Database:** PostgreSQL (Neon free tier on Vercel)
- **Frontend:** Vanilla JS, CSS custom properties
- **Auth:** PBKDF2 password hashing, 12h session tokens
- **Deploy:** Vercel (serverless)

## Deploy to Vercel

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit — Balance Lab research tracker"
git remote add origin https://github.com/YOUR_USERNAME/balance-lab.git
git push -u origin main
```

### 2. Import in Vercel

1. Go to [vercel.com/new](https://vercel.com/new)
2. Click **Import Git Repository** and select your `balance-lab` repo
3. Framework preset: **Other**
4. Click **Deploy**

### 3. Add a Postgres database

1. In your Vercel project dashboard, go to **Storage** → **Create Database** → **Neon Postgres** (free)
2. This auto-sets `POSTGRES_URL` / `DATABASE_URL` environment variables

### 4. Set environment variables

In **Settings → Environment Variables**, add:

| Variable | Value | Required |
|---|---|---|
| `ADMIN_KEY` | A secret string for researcher dashboard access | Yes |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (leave blank to disable) | No |

### 5. Redeploy

After adding env vars, trigger a redeploy from the Deployments tab.

## Local Development

```bash
pip install -r requirements.txt
export DATABASE_URL="your-local-postgres-url"
export ADMIN_KEY="dev-key"
uvicorn api.index:app --reload
```

## Project Structure

```
├── api/
│   └── index.py          # FastAPI backend (all endpoints)
├── public/
│   ├── index.html         # Entry page
│   ├── style.css          # Theme and layout
│   ├── app.js             # Frontend logic
│   └── content.js         # Study content (practices, scripts, activities)
├── vercel.json            # Vercel routing config
├── requirements.txt       # Python dependencies
└── .env.example           # Environment variable template
```

## License

Private research tool. Not for redistribution.

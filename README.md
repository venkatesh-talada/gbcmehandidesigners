# GBC Mehandi Designers

Promotional portfolio and client review web application for **GBC Mehandi Designers**, featuring a unified 3-page interface (**Home**, **My Works**, **Reviews**) with both Client Mode and authorized Artist Mode.

## Features

- **Unified 3-Page Interface** (`/`, `/works`, `/reviews`):
  - **Home**: Promotional showcase, services, recent portfolio highlights, client love previews, and direct booking links.
  - **My Works**: Filterable mehandi portfolio (`Bridal`, `Arabic`, `Minimalist`, `Festive`, `Engagement`) with full-screen design lightbox and direct booking links.
  - **Reviews**: Public client review wall with photo uploads—clients only enter their name (no login required).
- **Artist Mode (Authorized)**:
  - Click **Artist Login** (top right) or **Artist Portal** (footer) and enter the artist password.
  - **Default Artist Password**: `Govardhini.4@` (set `ARTIST_PIN` environment variable to customize).
  - Unlocks adding new works with images, deleting works, and editing/replying to/deleting client reviews while keeping the exact same 3-page interface.
- **Booking Contact Info**:
  - Phone / WhatsApp: `7680044057`
  - Instagram: `https://www.instagram.com/gbcmehandidesigners?jplx=aDFmdDh5ZGJpbm16`
- **Installable Mobile App (PWA)**:
  - Includes web app manifest (`/manifest.webmanifest`), service worker (`/sw.js`), app icons (`/icons/`), and **Get App / Download Mobile App** buttons with one-tap install on supported Android/Chrome browsers plus step-by-step instructions for iOS Safari.

## Run Locally

```bash
npm install
npm start
```

Open `http://localhost:3000`.

To run with a custom artist passcode:

```powershell
$env:ARTIST_PIN="your-secret-password"
npm start
```

## Deploy to Production (with Persistent Image Storage & HTTPS)

Because the app stores uploaded mehandi photos and client reviews on disk (`DATA_DIR`), deploy it to a Node.js host with a persistent disk/volume (which also provides HTTPS automatically so mobile PWA installation works):

### Option A: Railway (Recommended — supports persistent volumes & instant HTTPS)
1. Install or connect Railway (or push this folder to a GitHub repository and create a new Railway project from the repo).
2. Add a **Volume** mounted at `/data` and set environment variable `DATA_DIR=/data`.
3. Optionally set `ARTIST_PIN=Govardhini.4@` and `SESSION_SECRET=<random-string>`.
4. Railway runs `npm start` automatically and gives you an `https://...` URL ready for clients and mobile app installation.

### Option B: Render (via `render.yaml`)
1. Push this project to GitHub (using `.gitignore`).
2. In Render, choose **New + -> Blueprint** and select your repository.
3. `render.yaml` configures `npm install`, `npm start`, `/health`, `ARTIST_PIN`, and a persistent disk at `/var/data/gbc-mehandi`.


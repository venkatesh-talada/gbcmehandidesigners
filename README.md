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

## Deploy to Vercel (Free Hobby Plan with Vercel Blob)

This project is configured for **Vercel** (`vercel.json` + Express + `@vercel/blob`):

1. Connect the GitHub repository to Vercel (Express framework preset is auto-detected, serving static files from `public/` and routing `/works` and `/reviews` via `vercel.json`).
2. Create and connect a **Vercel Blob** store (`BLOB_READ_WRITE_TOKEN`) in **Storage** so uploaded mehandi designs and client reviews persist across deployments.
3. Set environment variables in Vercel Project Settings:
   - `ARTIST_PIN=Govardhini.4@`
   - `SESSION_SECRET=<random-hex-string>`
4. Deploy — Vercel provides an `https://*.vercel.app` URL with automatic HTTPS for mobile PWA installation.


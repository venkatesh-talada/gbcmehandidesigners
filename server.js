const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const { put, del, list } = require('@vercel/blob');

const app = express();
app.set('trust proxy', 1);

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const IS_VERCEL = Boolean(process.env.VERCEL);
const USE_BLOB = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const PORT = Number(process.env.PORT) || 3000;
const ARTIST_PIN = String(process.env.ARTIST_PIN || 'Govardhini.4@');
const SESSION_SECRET = process.env.SESSION_SECRET || getOrCreateSecret();
const COOKIE_NAME = 'gbc_artist_session';

if (!IS_VERCEL && !USE_BLOB) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getOrCreateSecret() {
  if (IS_VERCEL || USE_BLOB) {
    return crypto.createHash('sha256').update(`gbc-fallback:${ARTIST_PIN}`).digest('hex');
  }
  const secretPath = path.join(DATA_DIR, '.session-secret');
  fs.mkdirSync(path.dirname(secretPath), { recursive: true });
  if (fs.existsSync(secretPath)) {
    return fs.readFileSync(secretPath, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretPath, generated, { mode: 0o600 });
  return generated;
}

const DEFAULT_SEED_DATA = {
  works: [],
  reviews: []
};

function ensureLocalDb() {
  if (IS_VERCEL || USE_BLOB) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    writeLocalDb(DEFAULT_SEED_DATA);
  }
}

function readLocalDb() {
  ensureLocalDb();
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  return {
    works: Array.isArray(parsed.works) ? parsed.works : [],
    reviews: Array.isArray(parsed.reviews) ? parsed.reviews : []
  };
}

function writeLocalDb(data) {
  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
}

// ==================== STORAGE ABSTRACTION (VERCEL BLOB OR LOCAL FS) ====================
async function listAllBlobs(prefix) {
  const all = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    all.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return all;
}

function isBlobUrl(url) {
  return typeof url === 'string' && url.includes('.blob.vercel-storage.com/');
}

async function uploadImage(file, folder) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;

  if (USE_BLOB) {
    const blob = await put(`uploads/${folder}/${filename}`, file.buffer, {
      access: 'public',
      contentType: file.mimetype || 'image/jpeg',
      addRandomSuffix: false
    });
    return blob.url;
  }

  ensureLocalDb();
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), file.buffer);
  return `/uploads/${filename}`;
}

async function deleteStoredImage(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return;
  if (USE_BLOB) {
    if (isBlobUrl(imageUrl)) {
      await del(imageUrl).catch(() => {});
    }
    return;
  }
  if (!imageUrl.startsWith('/uploads/')) return;
  const filename = path.basename(imageUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (fullPath.startsWith(UPLOADS_DIR) && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

async function listWorks() {
  if (!USE_BLOB) {
    const db = readLocalDb();
    return [...db.works].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  const blobs = await listAllBlobs('records/works/');
  const items = await Promise.all(
    blobs.map(async (b) => {
      try {
        const res = await fetch(b.url);
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    })
  );
  return items
    .filter(Boolean)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

async function createWork(work) {
  if (!USE_BLOB) {
    const db = readLocalDb();
    db.works.unshift(work);
    writeLocalDb(db);
    return work;
  }
  await put(`records/works/${work.id}.json`, JSON.stringify(work), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false
  });
  return work;
}

async function deleteWork(id) {
  if (!USE_BLOB) {
    const db = readLocalDb();
    const idx = db.works.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const [removed] = db.works.splice(idx, 1);
    writeLocalDb(db);
    await deleteStoredImage(removed.imageUrl);
    return removed;
  }

  const blobs = await listAllBlobs(`records/works/${id}`);
  const exact = blobs.filter((b) => b.pathname === `records/works/${id}.json`);
  if (exact.length === 0) return null;

  let removed = { id };
  try {
    const res = await fetch(exact[0].url);
    if (res.ok) removed = await res.json();
  } catch {}

  const urlsToDelete = exact.map((b) => b.url);
  if (isBlobUrl(removed.imageUrl)) {
    urlsToDelete.push(removed.imageUrl);
  }
  await del(urlsToDelete);
  return removed;
}

async function listReviews() {
  if (!USE_BLOB) {
    const db = readLocalDb();
    return [...db.reviews].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  const blobs = await listAllBlobs('records/reviews/');
  // Sort newest uploaded blob first so any overlapping edit versions deduplicate cleanly
  blobs.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

  const byId = new Map();
  const parsed = await Promise.all(
    blobs.map(async (b) => {
      try {
        const res = await fetch(b.url);
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    })
  );
  for (const item of parsed) {
    if (item && item.id && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  return [...byId.values()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

async function createReview(review) {
  if (!USE_BLOB) {
    const db = readLocalDb();
    db.reviews.unshift(review);
    writeLocalDb(db);
    return review;
  }
  await put(`records/reviews/${review.id}--${Date.now()}.json`, JSON.stringify(review), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false
  });
  return review;
}

async function updateReview(id, updater) {
  if (!USE_BLOB) {
    const db = readLocalDb();
    const review = db.reviews.find((item) => item.id === id);
    if (!review) return null;
    const errorOrUpdated = updater(review);
    if (errorOrUpdated && errorOrUpdated.validationError) {
      return errorOrUpdated;
    }
    writeLocalDb(db);
    return review;
  }

  const blobs = await listAllBlobs(`records/reviews/${id}--`);
  if (blobs.length === 0) return null;
  blobs.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

  const currentRes = await fetch(blobs[0].url);
  if (!currentRes.ok) return null;
  const review = await currentRes.json();

  const errorOrUpdated = updater(review);
  if (errorOrUpdated && errorOrUpdated.validationError) {
    return errorOrUpdated;
  }

  await put(`records/reviews/${id}--${Date.now()}.json`, JSON.stringify(review), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false
  });
  await del(blobs.map((b) => b.url)).catch(() => {});
  return review;
}

async function deleteReview(id) {
  if (!USE_BLOB) {
    const db = readLocalDb();
    const idx = db.reviews.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const [removed] = db.reviews.splice(idx, 1);
    writeLocalDb(db);
    await deleteStoredImage(removed.imageUrl);
    return removed;
  }

  const blobs = await listAllBlobs(`records/reviews/${id}--`);
  if (blobs.length === 0) return null;
  blobs.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

  let removed = { id };
  try {
    const res = await fetch(blobs[0].url);
    if (res.ok) removed = await res.json();
  } catch {}

  const urlsToDelete = blobs.map((b) => b.url);
  if (isBlobUrl(removed.imageUrl)) {
    urlsToDelete.push(removed.imageUrl);
  }
  await del(urlsToDelete);
  return removed;
}

// ==================== AUTH & COOKIES ====================
function createSessionToken() {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'artist',
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000
    })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return false;
  }
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return decoded.role === 'artist' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  return header.split(';').reduce((acc, part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      acc[key] = val;
    }
    return acc;
  }, {});
}

function isArtistRequest(req) {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[COOKIE_NAME]);
}

function requireArtist(req, res, next) {
  if (!isArtistRequest(req)) {
    return res.status(401).json({ error: 'Artist authorization required.' });
  }
  next();
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, WEBP, or GIF images are allowed.'));
    }
  }
});

// ==================== MIDDLEWARE & STATIC (LOCAL) ====================
app.use(express.json({ limit: '1mb' }));

if (!IS_VERCEL) {
  app.get('/manifest.webmanifest', (_req, res) => {
    res.type('application/manifest+json');
    res.sendFile(path.join(PUBLIC_DIR, 'manifest.webmanifest'));
  });
  app.get('/sw.js', (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.type('application/javascript');
    res.sendFile(path.join(PUBLIC_DIR, 'sw.js'));
  });
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));
  app.use(express.static(PUBLIC_DIR));
}

// ==================== API ROUTES ====================
app.get('/api/auth/session', (req, res) => {
  res.json({ isArtist: isArtistRequest(req) });
});

app.post('/api/auth/login', (req, res) => {
  const submittedPin = String(req.body?.pin || '').trim();
  const a = Buffer.from(submittedPin);
  const b = Buffer.from(ARTIST_PIN);
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!valid) {
    return res.status(401).json({ error: 'Incorrect artist password.' });
  }
  const token = createSessionToken();
  const isHttps = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  res.json({ isArtist: true });
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ isArtist: false });
});

// Works endpoints
app.get('/api/works', async (_req, res, next) => {
  try {
    const works = await listWorks();
    res.json({ works });
  } catch (err) {
    next(err);
  }
});

app.post('/api/works', requireArtist, upload.single('image'), async (req, res, next) => {
  try {
    const title = String(req.body?.title || '').trim();
    const category = String(req.body?.category || 'Bridal').trim();
    const description = String(req.body?.description || '').trim();

    if (!title) {
      return res.status(400).json({ error: 'Please provide a design title.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a design image.' });
    }

    const imageUrl = await uploadImage(req.file, 'works');
    const work = {
      id: `work-${crypto.randomUUID()}`,
      title: title.slice(0, 100),
      category: category.slice(0, 40) || 'Bridal',
      description: description.slice(0, 400),
      imageUrl,
      createdAt: new Date().toISOString()
    };

    await createWork(work);
    res.status(201).json({ work });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/works/:id', requireArtist, async (req, res, next) => {
  try {
    const removed = await deleteWork(req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Work not found.' });
    }
    res.json({ deletedId: removed.id });
  } catch (err) {
    next(err);
  }
});

// Reviews endpoints
app.get('/api/reviews', async (_req, res, next) => {
  try {
    const reviews = await listReviews();
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

app.post('/api/reviews', upload.single('image'), async (req, res, next) => {
  try {
    const clientName = String(req.body?.clientName || '').trim();
    const occasion = String(req.body?.occasion || 'Bridal Mehandi').trim();
    const comment = String(req.body?.comment || '').trim();
    const rawRating = Number(req.body?.rating || 5);
    const rating = Number.isFinite(rawRating)
      ? Math.min(5, Math.max(1, Math.round(rawRating)))
      : 5;

    if (!clientName) {
      return res.status(400).json({ error: 'Please enter your name to submit a review.' });
    }
    if (!comment) {
      return res
        .status(400)
        .json({ error: 'Please share a few words about your mehandi experience.' });
    }

    const imageUrl = req.file ? await uploadImage(req.file, 'reviews') : '';
    const review = {
      id: `rev-${crypto.randomUUID()}`,
      clientName: clientName.slice(0, 80),
      occasion: occasion.slice(0, 60) || 'Custom Mehandi',
      rating,
      comment: comment.slice(0, 600),
      artistReply: '',
      imageUrl,
      createdAt: new Date().toISOString()
    };

    await createReview(review);
    res.status(201).json({ review });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/reviews/:id', requireArtist, async (req, res, next) => {
  try {
    const result = await updateReview(req.params.id, (review) => {
      if (req.body?.clientName !== undefined) {
        const trimmed = String(req.body.clientName).trim();
        if (!trimmed) return { validationError: 'Client name cannot be empty.' };
        review.clientName = trimmed.slice(0, 80);
      }
      if (req.body?.occasion !== undefined) {
        review.occasion = String(req.body.occasion).trim().slice(0, 60);
      }
      if (req.body?.comment !== undefined) {
        const trimmedComment = String(req.body.comment).trim();
        if (!trimmedComment) return { validationError: 'Review text cannot be empty.' };
        review.comment = trimmedComment.slice(0, 600);
      }
      if (req.body?.rating !== undefined) {
        const num = Number(req.body.rating);
        if (Number.isFinite(num)) {
          review.rating = Math.min(5, Math.max(1, Math.round(num)));
        }
      }
      if (req.body?.artistReply !== undefined) {
        review.artistReply = String(req.body.artistReply).trim().slice(0, 400);
      }
      return review;
    });

    if (!result) {
      return res.status(404).json({ error: 'Review not found.' });
    }
    if (result.validationError) {
      return res.status(400).json({ error: result.validationError });
    }
    res.json({ review: result });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/reviews/:id', requireArtist, async (req, res, next) => {
  try {
    const removed = await deleteReview(req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Review not found.' });
    }
    res.json({ deletedId: removed.id });
  } catch (err) {
    next(err);
  }
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, storage: USE_BLOB ? 'vercel-blob' : 'local-fs' });
});

const INDEX_HTML_PATH = path.join(PUBLIC_DIR, 'index.html');
app.get(['/', '/works', '/reviews'], async (req, res, next) => {
  try {
    if (fs.existsSync(INDEX_HTML_PATH)) {
      return res.sendFile(INDEX_HTML_PATH);
    }
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const cdnRes = await fetch(`${proto}://${req.headers.host}/index.html`);
    const html = await cdnRes.text();
    res.status(cdnRes.status).type('text/html; charset=utf-8').send(html);
  } catch (err) {
    next(err);
  }
});

// Error handler
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Image must be smaller than 4 MB.' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message || 'Invalid request.' });
  }
  res.status(500).json({ error: 'Unexpected server error.' });
});

if (!IS_VERCEL) {
  ensureLocalDb();
  app.listen(PORT, () => {
    console.log(`GBC Mehandi Designers server running at http://localhost:${PORT}`);
  });
}

module.exports = app;

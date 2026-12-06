const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');

const app = express();
app.set('trust proxy', 1);

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const PORT = Number(process.env.PORT) || 3000;
const ARTIST_PIN = String(process.env.ARTIST_PIN || 'Govardhini.4@');
const SESSION_SECRET = process.env.SESSION_SECRET || getOrCreateSecret();
const COOKIE_NAME = 'gbc_artist_session';

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

function getOrCreateSecret() {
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
  works: [
    {
      id: 'work-bridal-royal',
      title: 'Royal Rajasthani Bridal Ensemble',
      category: 'Bridal',
      description: 'Full-arm traditional bridal mehandi featuring intricate peacock motifs, lotus domes, and fine jaali latticework stained to a deep maroon.',
      imageUrl: '/images/work-bridal-full.jpg',
      createdAt: '2026-11-18T10:30:00.000Z'
    },
    {
      id: 'work-arabic-floral',
      title: 'Velvet Rose Arabic Trail',
      category: 'Arabic',
      description: 'Graceful diagonal floral vine with bold shaded roses, delicate leafy strokes, and airy negative space from wrist to fingertip.',
      imageUrl: '/images/work-arabic-floral.jpg',
      createdAt: '2026-11-22T14:15:00.000Z'
    },
    {
      id: 'work-mandala-minimal',
      title: 'Lotus Bloom Palm Mandala',
      category: 'Minimalist',
      description: 'Contemporary geometric lotus mandala centered on the palm, paired with crisp pearl-chain fingertip detailing for engagements.',
      imageUrl: '/images/work-mandala-minimal.jpg',
      createdAt: '2026-11-27T09:00:00.000Z'
    },
    {
      id: 'work-festive-sangeet',
      title: 'Sangeet & Festive Jaali Heritage',
      category: 'Festive',
      description: 'Celebratory mehandi weaving arched jharokha domes, dotted pearl borders, and scalloped cuffs tailored for Karwa Chauth & Sangeet nights.',
      imageUrl: '/images/work-festive-karwachauth.jpg',
      createdAt: '2026-12-01T16:45:00.000Z'
    }
  ],
  reviews: [
    {
      id: 'rev-ananya',
      clientName: 'Ananya Sharma',
      occasion: 'Bridal Mehandi',
      rating: 5,
      comment: 'My bridal stain turned out unbelievably dark and crisp! Everyone at the wedding kept asking who designed the delicate lotus mandalas.',
      artistReply: 'Thank you so much, Ananya! Wishing you a lifetime of joy and warmth.',
      imageUrl: '/images/hero-bridal.jpg',
      createdAt: '2026-11-20T12:00:00.000Z'
    },
    {
      id: 'rev-meera',
      clientName: 'Meera Reddy',
      occasion: 'Engagement',
      rating: 5,
      comment: 'So patient, punctual, and hygienic with 100% natural organic henna paste. The Arabic floral trail looked effortless in all our photos.',
      artistReply: '',
      imageUrl: '/images/work-arabic-floral.jpg',
      createdAt: '2026-11-29T18:20:00.000Z'
    },
    {
      id: 'rev-kavya',
      clientName: 'Kavya Nair',
      occasion: 'Sangeet Celebration',
      rating: 5,
      comment: 'Booked GBC Mehandi Designers for our entire Sangeet bridal party—every guest loved their custom minimalist mandalas!',
      artistReply: '',
      imageUrl: '',
      createdAt: '2026-12-03T11:10:00.000Z'
    }
  ]
};

function ensureDb() {
  if (!fs.existsSync(DB_PATH)) {
    writeDb(DEFAULT_SEED_DATA);
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  return {
    works: Array.isArray(parsed.works) ? parsed.works : [],
    reviews: Array.isArray(parsed.reviews) ? parsed.reviews : []
  };
}

function writeDb(data) {
  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
}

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

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.png';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, WEBP, or GIF images are allowed.'));
    }
  }
});

function deleteUploadIfLocal(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return;
  if (!imageUrl.startsWith('/uploads/')) return;
  const filename = path.basename(imageUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (fullPath.startsWith(UPLOADS_DIR) && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

app.use(express.json({ limit: '1mb' }));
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

// Auth endpoints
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
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(req.secure),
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
app.get('/api/works', (_req, res) => {
  const db = readDb();
  const sorted = [...db.works].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ works: sorted });
});

app.post('/api/works', requireArtist, upload.single('image'), (req, res) => {
  const title = String(req.body?.title || '').trim();
  const category = String(req.body?.category || 'Bridal').trim();
  const description = String(req.body?.description || '').trim();

  if (!title) {
    if (req.file) deleteUploadIfLocal(`/uploads/${req.file.filename}`);
    return res.status(400).json({ error: 'Please provide a design title.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a design image.' });
  }

  const db = readDb();
  const work = {
    id: `work-${crypto.randomUUID()}`,
    title: title.slice(0, 100),
    category: category.slice(0, 40) || 'Bridal',
    description: description.slice(0, 400),
    imageUrl: `/uploads/${req.file.filename}`,
    createdAt: new Date().toISOString()
  };

  db.works.unshift(work);
  writeDb(db);
  res.status(201).json({ work });
});

app.delete('/api/works/:id', requireArtist, (req, res) => {
  const db = readDb();
  const idx = db.works.findIndex((item) => item.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Work not found.' });
  }
  const [removed] = db.works.splice(idx, 1);
  writeDb(db);
  deleteUploadIfLocal(removed.imageUrl);
  res.json({ deletedId: removed.id });
});

// Reviews endpoints
app.get('/api/reviews', (_req, res) => {
  const db = readDb();
  const sorted = [...db.reviews].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ reviews: sorted });
});

// Public client review submission (name only required, no login needed)
app.post('/api/reviews', upload.single('image'), (req, res) => {
  const clientName = String(req.body?.clientName || '').trim();
  const occasion = String(req.body?.occasion || 'Bridal Mehandi').trim();
  const comment = String(req.body?.comment || '').trim();
  const rawRating = Number(req.body?.rating || 5);
  const rating = Number.isFinite(rawRating) ? Math.min(5, Math.max(1, Math.round(rawRating))) : 5;

  if (!clientName) {
    if (req.file) deleteUploadIfLocal(`/uploads/${req.file.filename}`);
    return res.status(400).json({ error: 'Please enter your name to submit a review.' });
  }
  if (!comment) {
    if (req.file) deleteUploadIfLocal(`/uploads/${req.file.filename}`);
    return res.status(400).json({ error: 'Please share a few words about your mehandi experience.' });
  }

  const db = readDb();
  const review = {
    id: `rev-${crypto.randomUUID()}`,
    clientName: clientName.slice(0, 80),
    occasion: occasion.slice(0, 60) || 'Custom Mehandi',
    rating,
    comment: comment.slice(0, 600),
    artistReply: '',
    imageUrl: req.file ? `/uploads/${req.file.filename}` : '',
    createdAt: new Date().toISOString()
  };

  db.reviews.unshift(review);
  writeDb(db);
  res.status(201).json({ review });
});

// Artist-only edit review
app.patch('/api/reviews/:id', requireArtist, (req, res) => {
  const db = readDb();
  const review = db.reviews.find((item) => item.id === req.params.id);
  if (!review) {
    return res.status(404).json({ error: 'Review not found.' });
  }

  if (req.body?.clientName !== undefined) {
    const trimmed = String(req.body.clientName).trim();
    if (!trimmed) return res.status(400).json({ error: 'Client name cannot be empty.' });
    review.clientName = trimmed.slice(0, 80);
  }
  if (req.body?.occasion !== undefined) {
    review.occasion = String(req.body.occasion).trim().slice(0, 60);
  }
  if (req.body?.comment !== undefined) {
    const trimmedComment = String(req.body.comment).trim();
    if (!trimmedComment) return res.status(400).json({ error: 'Review text cannot be empty.' });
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

  writeDb(db);
  res.json({ review });
});

// Artist-only delete review
app.delete('/api/reviews/:id', requireArtist, (req, res) => {
  const db = readDb();
  const idx = db.reviews.findIndex((item) => item.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Review not found.' });
  }
  const [removed] = db.reviews.splice(idx, 1);
  writeDb(db);
  deleteUploadIfLocal(removed.imageUrl);
  res.json({ deletedId: removed.id });
});

// Error handler for multer / JSON errors
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Image must be smaller than 8 MB.' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message || 'Invalid request.' });
  }
  res.status(500).json({ error: 'Unexpected server error.' });
});

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// Serve SPA pages for Home, My Works, Reviews
app.get(['/', '/works', '/reviews'], (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

ensureDb();
app.listen(PORT, () => {
  console.log(`GBC Mehandi Designers server running at http://localhost:${PORT}`);
});

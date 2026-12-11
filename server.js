import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_VERCEL = Boolean(process.env.VERCEL);
const KV_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const KV_TOKEN = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const HAS_KV = Boolean(KV_URL && KV_TOKEN);

const DATA_DIR = IS_VERCEL ? path.join('/tmp', 'aseanspa-data') : path.join(__dirname, 'data');
const BOOKINGS_FILE = path.join(DATA_DIR, 'bookings.json');
const AUTH_FILE = path.join(DATA_DIR, 'reception-auth.json');

if (!HAS_KV) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const RECEPTION_USERNAME = (process.env.RECEPTION_USERNAME || 'asean').trim();
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const KV_BOOKINGS_KEY = 'aseanspa:bookings';
const KV_AUTH_KEY = 'aseanspa:reception_auth';

// Authoritative service catalog & pricing matching published rates
const TREATMENTS = {
  'swedish-massage': {
    name: 'Swedish Massage',
    baseMins: 60,
    spaPrice: 350,
    homeHotel: { deca: 350, talisay: 500, outside_talisay: 700, nustar: 800, beyond_nustar: 1200 },
    beyondMode: 'fixed',
    walkInOnly: false,
    addon: null,
  },
  'thai-massage': {
    name: 'Thai Massage',
    baseMins: 60,
    spaPrice: 500,
    homeHotel: { deca: 500, talisay: 750, outside_talisay: 1000, nustar: 1000, beyond_nustar: 1300 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'sports-massage': {
    name: 'Sports Massage',
    baseMins: 60,
    spaPrice: 500,
    homeHotel: { deca: 500, talisay: 750, outside_talisay: 1000, nustar: 1000, beyond_nustar: 1300 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'deep-tissue-massage': {
    name: 'Deep Tissue Massage',
    baseMins: 60,
    spaPrice: 500,
    homeHotel: { deca: 500, talisay: 750, outside_talisay: 1000, nustar: 1000, beyond_nustar: 1300 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'pre-natal-massage': {
    name: 'Pre-Natal Massage',
    baseMins: 60,
    spaPrice: 350,
    homeHotel: { deca: 350, talisay: 500, outside_talisay: 700, nustar: 800, beyond_nustar: 1200 },
    beyondMode: 'fixed',
    walkInOnly: false,
    addon: null,
  },
  'hot-stone-massage': {
    name: 'Hot Stone Massage',
    baseMins: 90,
    spaPrice: 750,
    homeHotel: { deca: 750, talisay: 900, outside_talisay: 1200, nustar: 1500, beyond_nustar: 1950 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'shiatsu': {
    name: 'Shiatsu',
    baseMins: 60,
    spaPrice: 500,
    homeHotel: { deca: 500, talisay: 750, outside_talisay: 1000, nustar: 1000, beyond_nustar: 1300 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'traditional-hilot': {
    name: 'Traditional Hilot with Leaf Scanning',
    baseMins: 90,
    spaPrice: 750,
    homeHotel: { deca: 750, talisay: 900, outside_talisay: 1200, nustar: 1500, beyond_nustar: 1950 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'slimming-massage': {
    name: 'Slimming Massage',
    baseMins: 90,
    spaPrice: 1000,
    homeHotel: { deca: 1000, talisay: 1200, outside_talisay: 1500, nustar: 1700, beyond_nustar: 2210 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'anti-cellulite-massage': {
    name: 'Anti-Cellulite Massage',
    baseMins: 90,
    spaPrice: 1000,
    homeHotel: { deca: 1000, talisay: 1200, outside_talisay: 1500, nustar: 1700, beyond_nustar: 2210 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'facial-treatment': {
    name: 'Facial Treatment',
    baseMins: 90,
    spaPrice: 1000,
    homeHotel: { deca: 1000, talisay: 1200, outside_talisay: 1500, nustar: 1700, beyond_nustar: 2210 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: 'Free facial massage',
  },
  'ventosa-massage': {
    name: 'Ventosa Massage',
    baseMins: 90,
    spaPrice: 1000,
    homeHotel: { deca: 1000, talisay: 1200, outside_talisay: 1500, nustar: 1700, beyond_nustar: 2210 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'foot-detox': {
    name: 'Foot Detox',
    baseMins: 60,
    spaPrice: 350,
    homeHotel: { deca: 350, talisay: 500, outside_talisay: 700, nustar: 800, beyond_nustar: 1200 },
    beyondMode: 'fixed',
    walkInOnly: false,
    homeOnly: true,
    addon: 'Free foot massage',
  },
  'foot-reflexology': {
    name: 'Foot Reflexology',
    baseMins: 60,
    spaPrice: 350,
    homeHotel: null,
    beyondMode: 'fixed',
    walkInOnly: true,
    addon: null,
  },
  'herbal-ball-massage': {
    name: 'Herbal Ball Massage',
    baseMins: 90,
    spaPrice: 1000,
    homeHotel: { deca: 750, talisay: 900, outside_talisay: 1200, nustar: 1500, beyond_nustar: 1950 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: 'Free back massage',
  },
  'group-promo-massage': {
    name: 'Group Promo Massage',
    baseMins: 60,
    spaPrice: 350,
    homeHotel: { deca: 350, talisay: 500, outside_talisay: 700, nustar: 800, beyond_nustar: 1200 },
    beyondMode: 'fixed',
    walkInOnly: false,
    homeOnly: true,
    addon: '₱50 off per person (2+ guests)',
  },
  'ear-candling': {
    name: 'Ear Candling',
    baseMins: 60,
    spaPrice: 350,
    homeHotel: { deca: 350, talisay: 500, outside_talisay: 700, nustar: 800, beyond_nustar: 1200 },
    beyondMode: 'fixed',
    walkInOnly: false,
    homeOnly: true,
    addon: 'Free 30-min back massage',
  },
  'body-scrub-wrap': {
    name: 'Body Scrub & Wrap',
    baseMins: 60,
    spaPrice: 500,
    homeHotel: { deca: 500, talisay: 750, outside_talisay: 1000, nustar: 1000, beyond_nustar: 1300 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
  'hot-oil-massage': {
    name: 'Hot Oil Massage',
    baseMins: 60,
    spaPrice: 400,
    homeHotel: { deca: 400, talisay: 600, outside_talisay: 1000, nustar: 800, beyond_nustar: 1040 },
    beyondMode: 'plus30',
    walkInOnly: false,
    addon: null,
  },
};

const VALID_MODES = new Set(['spa', 'home', 'hotel']);
const VALID_ZONES = new Set(['spa', 'deca', 'talisay', 'outside_talisay', 'nustar', 'beyond_nustar']);
const VALID_STATUSES = new Set(['pending', 'confirmed', 'in_session', 'completed', 'cancelled']);
const VALID_PAYMENTS = new Set(['Cash', 'GCash', 'PayMaya', 'Bank transfer', 'Credit card']);

function getCebuTodayString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getPersistenceMode() {
  if (HAS_KV) return 'kv';
  if (IS_VERCEL) return 'tmp';
  return 'disk';
}

async function kvCommand(args) {
  const res = await fetch(KV_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    throw new Error(`KV request failed (${res.status})`);
  }
  return res.json();
}

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

async function readBookings() {
  if (HAS_KV) {
    try {
      const data = await kvCommand(['GET', KV_BOOKINGS_KEY]);
      if (!data || !data.result) return [];
      const parsed = JSON.parse(data.result);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  try {
    if (!fs.existsSync(BOOKINGS_FILE)) return [];
    const raw = fs.readFileSync(BOOKINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveBookings(bookings) {
  if (HAS_KV) {
    await kvCommand(['SET', KV_BOOKINGS_KEY, JSON.stringify(bookings)]);
    return;
  }
  atomicWriteJson(BOOKINGS_FILE, bookings);
}

async function readAuthRecord() {
  if (HAS_KV) {
    try {
      const data = await kvCommand(['GET', KV_AUTH_KEY]);
      if (!data || !data.result) return null;
      const parsed = JSON.parse(data.result);
      if (parsed && typeof parsed.hash === 'string' && typeof parsed.salt === 'string') {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const raw = fs.readFileSync(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.hash === 'string' && typeof parsed.salt === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function saveAuthRecord(record) {
  if (HAS_KV) {
    await kvCommand(['SET', KV_AUTH_KEY, JSON.stringify(record)]);
    return;
  }
  atomicWriteJson(AUTH_FILE, record);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualHex(aHex, bHex) {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function safeEqualStrings(a, b) {
  const aHash = crypto.createHash('sha256').update(String(a)).digest();
  const bHash = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

async function getAuthState() {
  const envPassword = (process.env.RECEPTION_PASSWORD || '').trim();
  if (envPassword.length > 0) {
    return { mode: 'env', needsSetup: false, username: RECEPTION_USERNAME };
  }
  const stored = await readAuthRecord();
  if (stored) {
    return { mode: 'stored', needsSetup: false, username: stored.username || RECEPTION_USERNAME };
  }
  return { mode: 'unclaimed', needsSetup: true, username: RECEPTION_USERNAME };
}

function signToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

// In-memory brute-force protection per IP
const loginAttempts = new Map();
function checkRateLimit(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || now > rec.resetAt) {
    return { allowed: true };
  }
  if (rec.count >= 12) {
    return { allowed: false, retryAfterSec: Math.ceil((rec.resetAt - now) / 1000) };
  }
  return { allowed: true };
}
function recordFailedAttempt(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || now > rec.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    rec.count += 1;
  }
}
function clearFailedAttempts(ip) {
  loginAttempts.delete(ip);
}

function requireReceptionAuth(req, res, next) {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Receptionist authentication required.' });
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'receptionist') {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  req.receptionUser = payload;
  next();
}

function computeBookingEstimate({ treatment, mode, zone, durationMins, guests }) {
  const unitBase = mode === 'spa' ? treatment.spaPrice : treatment.homeHotel[zone];
  const multiplier = durationMins / treatment.baseMins;
  const treatmentSubtotal = Math.round(unitBase * multiplier * guests);
  const groupDiscount = guests >= 2 ? 50 * guests : 0;
  const afterDiscount = Math.max(0, treatmentSubtotal - groupDiscount);
  const travelFeeMin = mode === 'spa' ? 0 : 150;
  const travelFeeMax = mode === 'spa' ? 0 : 300;

  return {
    unitRate: unitBase,
    unitDurationMins: treatment.baseMins,
    treatmentSubtotal,
    groupDiscount,
    serviceTotal: afterDiscount,
    travelFeeRange: mode === 'spa' ? '₱0 (At Spa)' : '₱150–₱300 (confirmed on dispatch)',
    travelFeeMin,
    travelFeeMax,
    estimatedTotalMin: afterDiscount + travelFeeMin,
    estimatedTotalMax: afterDiscount + travelFeeMax,
  };
}

let broadcastToReceptionists = () => {};
let broadcastToGuest = () => {};

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '64kb' }));

// Protect internal data & server files from static exposure
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (
    p.startsWith('/data') ||
    p.startsWith('/node_modules') ||
    p.startsWith('/scripts') ||
    p === '/server.js' ||
    p === '/package.json' ||
    p === '/package-lock.json' ||
    p === '/vercel.json' ||
    p.startsWith('/.env') ||
    p.startsWith('/.git')
  ) {
    return res.status(404).end();
  }
  next();
});

app.use('/vendor/three', express.static(path.join(__dirname, 'vendor', 'three')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build')));
app.use(express.static(__dirname, { extensions: ['html'] }));

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    cebuToday: getCebuTodayString(),
    realtime: IS_VERCEL ? 'polling' : 'websocket',
    persistence: getPersistenceMode(),
  });
});

// Receptionist auth status
app.get('/api/auth/status', async (_req, res) => {
  const state = await getAuthState();
  res.json({
    needsSetup: state.needsSetup,
    username: state.username,
    cebuToday: getCebuTodayString(),
    realtime: IS_VERCEL ? 'polling' : 'websocket',
    persistence: getPersistenceMode(),
  });
});

// One-time receptionist password setup (when env secret is not configured yet)
app.post('/api/auth/setup', async (req, res) => {
  const state = await getAuthState();
  if (!state.needsSetup) {
    return res.status(409).json({ error: 'Receptionist account is already configured. Please sign in.' });
  }
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || username.trim().toLowerCase() !== state.username.toLowerCase()) {
    return res.status(400).json({ error: `Username must be "${state.username}".` });
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  await saveAuthRecord({
    username: state.username,
    salt,
    hash,
    createdAt: new Date().toISOString(),
  });
  const exp = Date.now() + TOKEN_TTL_MS;
  const token = signToken({ role: 'receptionist', username: state.username, exp });
  res.status(201).json({ token, username: state.username, expiresAt: exp });
});

// Receptionist sign-in
app.post('/api/auth/login', async (req, res) => {
  const ip = req.ip || 'unknown';
  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    return res.status(429).json({ error: `Too many sign-in attempts. Try again in ${rl.retryAfterSec}s.` });
  }

  const state = await getAuthState();
  if (state.needsSetup) {
    return res.status(412).json({ error: 'Receptionist password not yet claimed. Complete first-time setup first.', needsSetup: true });
  }

  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const validUser = username.trim().toLowerCase() === state.username.toLowerCase();
  let validPass = false;

  if (state.mode === 'env') {
    validPass = safeEqualStrings(password, process.env.RECEPTION_PASSWORD.trim());
  } else {
    const stored = await readAuthRecord();
    if (stored) {
      const candidateHash = hashPassword(password, stored.salt);
      validPass = safeEqualHex(candidateHash, stored.hash);
    }
  }

  if (!validUser || !validPass) {
    recordFailedAttempt(ip);
    return res.status(401).json({ error: 'Invalid receptionist username or password.' });
  }

  clearFailedAttempts(ip);
  const exp = Date.now() + TOKEN_TTL_MS;
  const token = signToken({ role: 'receptionist', username: state.username, exp });
  res.json({ token, username: state.username, expiresAt: exp });
});

app.get('/api/auth/verify', requireReceptionAuth, (req, res) => {
  res.json({ ok: true, username: req.receptionUser.username, cebuToday: getCebuTodayString() });
});

// Public booking submission
app.post('/api/bookings', async (req, res) => {
  const body = req.body || {};
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const mode = typeof body.mode === 'string' ? body.mode.trim() : '';
  const zone = mode === 'spa' ? 'spa' : (typeof body.zone === 'string' ? body.zone.trim() : '');
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const treatmentId = typeof body.treatmentId === 'string' ? body.treatmentId.trim() : '';
  const durationMins = Number(body.durationMins);
  const guests = Number(body.guests);
  const bookingDate = typeof body.bookingDate === 'string' ? body.bookingDate.trim() : '';
  const bookingTime = typeof body.bookingTime === 'string' ? body.bookingTime.trim() : '';
  const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.trim() : '';
  const preferredTherapist = typeof body.preferredTherapist === 'string' ? body.preferredTherapist.trim() : '';
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  if (customerName.length < 2 || customerName.length > 80) {
    return res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
  }
  const phoneDigits = phone.replace(/[^\d]/g, '');
  if (phoneDigits.length < 7 || phone.length > 25) {
    return res.status(400).json({ error: 'Please enter a valid mobile or phone number.' });
  }
  if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
  }
  if (!VALID_MODES.has(mode)) {
    return res.status(400).json({ error: 'Please select Spa, Home service, or Hotel service.' });
  }
  if (!VALID_ZONES.has(zone) || (mode !== 'spa' && zone === 'spa')) {
    return res.status(400).json({ error: 'Please select a valid Cebu service location.' });
  }
  const needsAddress = (mode === 'home' || mode === 'hotel') && zone !== 'deca';
  if (needsAddress && (address.length < 4 || address.length > 200)) {
    return res.status(400).json({ error: 'Please provide your home address or hotel name and room number.' });
  }
  const treatment = TREATMENTS[treatmentId];
  if (!treatment) {
    return res.status(400).json({ error: 'Selected treatment is not recognized.' });
  }
  if (treatment.walkInOnly && mode !== 'spa') {
    return res.status(400).json({ error: `${treatment.name} is walk-in only at our M. C. Briones St. spa.` });
  }
  if (![60, 90, 120, 150, 180].includes(durationMins)) {
    return res.status(400).json({ error: 'Please select a valid treatment duration.' });
  }
  if ((mode === 'home' || mode === 'hotel') && durationMins < 120) {
    return res.status(400).json({ error: 'Home and hotel service bookings require a minimum of 2 hours (120 mins).' });
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > 10) {
    return res.status(400).json({ error: 'Guest count must be between 1 and 10.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
    return res.status(400).json({ error: 'Please select a valid booking date.' });
  }
  const cebuToday = getCebuTodayString();
  if (bookingDate < cebuToday) {
    return res.status(400).json({ error: 'Booking date cannot be in the past.' });
  }
  if (!/^(1[2-9]|2[0-3]):(00|30)$/.test(bookingTime)) {
    return res.status(400).json({ error: 'Please select an available time between 12:00 PM and 11:30 PM.' });
  }
  if (!VALID_PAYMENTS.has(paymentMethod)) {
    return res.status(400).json({ error: 'Please choose a valid payment method.' });
  }
  if (paymentMethod === 'Credit card' && mode !== 'spa') {
    return res.status(400).json({ error: 'Credit cards are accepted at our Cebu City spa location only.' });
  }
  if (preferredTherapist.length > 60 || notes.length > 300) {
    return res.status(400).json({ error: 'Therapist preference or notes exceeded maximum length.' });
  }

  const estimate = computeBookingEstimate({ treatment, mode, zone, durationMins, guests });
  const datePart = bookingDate.replace(/-/g, '');
  const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  const booking = {
    id: crypto.randomUUID(),
    reference: `ASN-${datePart}-${randPart}`,
    customerName,
    phone,
    email,
    mode,
    zone,
    address: mode === 'spa'
      ? 'Unit 2, Wellness Plaza, M. C. Briones St., Cebu City'
      : (zone === 'deca' && !address ? 'Deca (ASEAN Spa area — M. C. Briones St.)' : address),
    treatmentId,
    treatmentName: treatment.name,
    durationMins,
    guests,
    bookingDate,
    bookingTime,
    paymentMethod,
    preferredTherapist,
    notes,
    addon: treatment.addon,
    estimate,
    status: 'pending',
    assignedTherapist: preferredTherapist || '',
    confirmedTravelFee: mode === 'spa' ? 0 : null,
    deskNotes: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const bookings = await readBookings();
  bookings.unshift(booking);
  await saveBookings(bookings);

  // Scoped token allowing the customer's browser tab to watch live updates for this booking only
  const guestToken = signToken({
    role: 'guest',
    reference: booking.reference,
    exp: Date.now() + TOKEN_TTL_MS,
  });

  broadcastToReceptionists({ type: 'booking:created', booking, cebuToday });

  res.status(201).json({
    booking: {
      id: booking.id,
      reference: booking.reference,
      customerName: booking.customerName,
      mode: booking.mode,
      zone: booking.zone,
      address: booking.address,
      treatmentName: booking.treatmentName,
      durationMins: booking.durationMins,
      guests: booking.guests,
      bookingDate: booking.bookingDate,
      bookingTime: booking.bookingTime,
      paymentMethod: booking.paymentMethod,
      addon: booking.addon,
      estimate: booking.estimate,
      status: booking.status,
      assignedTherapist: booking.assignedTherapist,
      confirmedTravelFee: booking.confirmedTravelFee,
      createdAt: booking.createdAt,
    },
    guestToken,
  });
});

// Guest-scoped live booking status polling endpoint (used on serverless platforms like Vercel)
app.get('/api/bookings/status', async (req, res) => {
  const reference = typeof req.query.reference === 'string' ? req.query.reference.trim() : '';
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'guest' || payload.reference !== reference) {
    return res.status(401).json({ error: 'Invalid guest status token.' });
  }
  const bookings = await readBookings();
  const found = bookings.find((b) => b.reference === reference);
  if (!found) {
    return res.status(404).json({ error: 'Booking not found.' });
  }
  res.json({
    reference: found.reference,
    status: found.status,
    assignedTherapist: found.assignedTherapist,
    confirmedTravelFee: found.confirmedTravelFee,
    updatedAt: found.updatedAt,
  });
});

// Receptionist protected endpoints
app.get('/api/bookings', requireReceptionAuth, async (req, res) => {
  const scope = typeof req.query.scope === 'string' ? req.query.scope : 'today';
  const cebuToday = getCebuTodayString();
  let list = await readBookings();

  if (scope === 'today') {
    list = list.filter((b) => b.bookingDate === cebuToday);
  } else if (scope === 'upcoming') {
    list = list.filter((b) => b.bookingDate >= cebuToday);
  }

  list.sort((a, b) => {
    if (a.bookingDate !== b.bookingDate) return a.bookingDate.localeCompare(b.bookingDate);
    if (a.bookingTime !== b.bookingTime) return a.bookingTime.localeCompare(b.bookingTime);
    return b.createdAt.localeCompare(a.createdAt);
  });

  res.json({ bookings: list, cebuToday });
});

app.patch('/api/bookings/:id', requireReceptionAuth, async (req, res) => {
  const id = req.params.id;
  const bookings = await readBookings();
  const idx = bookings.findIndex((b) => b.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Booking not found.' });
  }

  const current = bookings[idx];
  const body = req.body || {};
  const nextStatus = typeof body.status === 'string' ? body.status.trim() : current.status;
  if (!VALID_STATUSES.has(nextStatus)) {
    return res.status(400).json({ error: 'Invalid booking status.' });
  }

  let assignedTherapist = current.assignedTherapist;
  if (typeof body.assignedTherapist === 'string') {
    assignedTherapist = body.assignedTherapist.trim().slice(0, 60);
  }

  let deskNotes = current.deskNotes;
  if (typeof body.deskNotes === 'string') {
    deskNotes = body.deskNotes.trim().slice(0, 300);
  }

  let confirmedTravelFee = current.confirmedTravelFee;
  if (body.confirmedTravelFee !== undefined && body.confirmedTravelFee !== null && body.confirmedTravelFee !== '') {
    const fee = Number(body.confirmedTravelFee);
    if (!Number.isFinite(fee) || fee < 0 || fee > 5000) {
      return res.status(400).json({ error: 'Travel fee must be a valid amount between ₱0 and ₱5,000.' });
    }
    confirmedTravelFee = Math.round(fee);
  }

  const updated = {
    ...current,
    status: nextStatus,
    assignedTherapist,
    confirmedTravelFee,
    deskNotes,
    updatedAt: new Date().toISOString(),
  };

  bookings[idx] = updated;
  await saveBookings(bookings);

  const cebuToday = getCebuTodayString();
  broadcastToReceptionists({ type: 'booking:updated', booking: updated, cebuToday });
  broadcastToGuest(updated.reference, {
    type: 'guest:booking_updated',
    reference: updated.reference,
    status: updated.status,
    assignedTherapist: updated.assignedTherapist,
    confirmedTravelFee: updated.confirmedTravelFee,
    updatedAt: updated.updatedAt,
  });

  res.json({ booking: updated });
});

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Endpoint not found.' });
  }
  res.sendFile(path.join(__dirname, 'index.html'));
});

if (!IS_VERCEL) {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  broadcastToReceptionists = (payload) => {
    const msg = JSON.stringify(payload);
    wss.clients.forEach((client) => {
      if (client.readyState === 1 && client.isReceptionist === true) {
        client.send(msg);
      }
    });
  };

  broadcastToGuest = (reference, payload) => {
    const msg = JSON.stringify(payload);
    wss.clients.forEach((client) => {
      if (client.readyState === 1 && client.guestReference === reference) {
        client.send(msg);
      }
    });
  };

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.isReceptionist = false;
    ws.guestReference = null;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(String(raw));
        if (!data || typeof data.type !== 'string') return;

        if (data.type === 'auth') {
          const payload = verifyToken(data.token);
          if (payload && payload.role === 'receptionist') {
            ws.isReceptionist = true;
            ws.send(JSON.stringify({ type: 'auth:ok', cebuToday: getCebuTodayString() }));
          } else {
            ws.isReceptionist = false;
            ws.send(JSON.stringify({ type: 'auth:error', error: 'Invalid or expired session token.' }));
          }
        } else if (data.type === 'subscribe_guest') {
          const payload = verifyToken(data.guestToken);
          if (payload && payload.role === 'guest' && payload.reference === data.reference) {
            ws.guestReference = payload.reference;
            ws.send(JSON.stringify({ type: 'guest:subscribed', reference: payload.reference }));
          }
        }
      } catch {
        // Ignore malformed client frames
      }
    });
  });

  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) {
        ws.terminate();
        return;
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  server.listen(PORT, HOST, () => {
    console.log(`ASEAN Spa server + WebSocket listening on http://${HOST}:${PORT}`);
  });
}

export default app;

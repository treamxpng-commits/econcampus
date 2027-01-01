import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildStudentsWorkbookSheets, buildXlsxBuffer } from './server-excel.mjs';
import adsModule from './js/ads.js';

const { sanitizeAdSettings } = adsModule;

const FALLBACK_SESSION_SECRET = crypto.randomBytes(32);

function getSessionSecret() {
  const explicit = typeof process.env.SESSION_SECRET === 'string' ? process.env.SESSION_SECRET.trim() : '';
  if (explicit) {
    return crypto.createHash('sha256').update(explicit).digest();
  }
  const adminPass = typeof process.env.ECON_ADMIN_PASSCODE === 'string' ? process.env.ECON_ADMIN_PASSCODE.trim() : '';
  if (adminPass) {
    return crypto.createHmac('sha256', 'econ-campus-session-v1').update(adminPass).digest();
  }
  return FALLBACK_SESSION_SECRET;
}

function getEnvAdminTokenVersion() {
  const adminPass = typeof process.env.ECON_ADMIN_PASSCODE === 'string' ? process.env.ECON_ADMIN_PASSCODE.trim() : '';
  if (!adminPass) return null;
  return `env:${crypto.createHash('sha256').update(adminPass).digest('hex').slice(0, 12)}`;
}

const SESSION_COOKIE_NAME = 'econ_session';
const SHORT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LONG_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;
const RECOVERY_LOCKOUT_MS = 15 * 60 * 1000;
const VALID_BATCHES = new Set(['2028', '2027', '7teen']);
const TEACHER_ADMIN_PHONES = new Set(['0729429295', '0713429295', '0706444353']);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const VALID_RECORDING_BATCHES = new Set(['all', '2028', '2027', '7teen']);
const VALID_ARCHIVE_KEYS = new Set([
  'pastPapers',
  'markingSchemes',
  'provincePapers',
  'govQuestionsAnswers',
  'termExamQuestionsAnswers'
]);
const VALID_RESOURCE_KEYS = new Set([
  'readingBook',
  'lessonPaper',
  'memoryBook',
  'shortNote',
  'mcqAnswers'
]);
const VALID_SLIP_STATUSES = new Set(['pending', 'approved', 'rejected']);
const SLIP_MAX_BODY_BYTES = 1536 * 1024;
const SLIP_MAX_DATA_URL_LENGTH = 1200 * 1024;
const SEED_2027_DEC_ID = '2027-dec-lesson08-v1';
const SEED_2027_DEC_FREE_ALL_ID = '2027-dec-lesson08-free-all-v1';
const DEC_2027_LESSON08_PDF = 'https://drive.google.com/file/d/1JPtb4aqrnOQa3aVkVqjj1DEQuiqUgoS4/view?usp=drive_link';

const DEC_2027_RECORDINGS = [
  {
    id: 'rec-2027-dec-l08-d14-p2',
    title: '2027 December — LESSON 08 | Day 14 (Part 2)',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-15',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 14 Part 2) — Econ Campus part 2. Class schedule: Tue 6:00 PM & Fri 6:30 PM. Lesson 08 PDF: ' + DEC_2027_LESSON08_PDF,
    videoUrl: 'https://www.youtube.com/watch?v=a6J5zsTaUtA'
  },
  {
    id: 'rec-2027-dec-l08-d14-p1',
    title: '2027 December — LESSON 08 | Day 14 (Part 1)',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-14',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 14 Part 1). Class schedule: Tue 6:00 PM & Fri 6:30 PM. Lesson 08 PDF: ' + DEC_2027_LESSON08_PDF,
    videoUrl: 'https://www.youtube.com/watch?v=jX-ifCe6Qp0'
  },
  {
    id: 'rec-2027-dec-l08-d13',
    title: '2027 December — LESSON 08 | Day 13',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-13',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 13) — Econ Campus LESSON 8.',
    videoUrl: 'https://www.youtube.com/watch?v=QckR6f5kH-U'
  },
  {
    id: 'rec-2027-dec-l08-d12',
    title: '2027 December — LESSON 08 | Day 12 — රාජ්‍ය ආදායම (අවසන්)',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-12',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 12) — රාජ්‍ය ආදායම අවසන්.',
    videoUrl: 'https://www.youtube.com/watch?v=Kl_ScehDpJo'
  },
  {
    id: 'rec-2027-dec-l08-d11',
    title: '2027 December — LESSON 08 | Day 11 — රාජ්‍ය ආදායම',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-11',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 11) — රාජ්‍ය ආදායම.',
    videoUrl: 'https://www.youtube.com/watch?v=hcx8Dv4Dm3I'
  },
  {
    id: 'rec-2027-dec-l08-d10',
    title: '2027 December — LESSON 08 | Day 10',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-10',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 10).',
    videoUrl: 'https://www.youtube.com/watch?v=TJWRzMjWpGk'
  },
  {
    id: 'rec-2027-dec-l08-d09',
    title: '2027 December — LESSON 08 | Day 09',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-09',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 09).',
    videoUrl: 'https://www.youtube.com/watch?v=QnjrzTI7wfA'
  },
  {
    id: 'rec-2027-dec-l08-d08',
    title: '2027 December — LESSON 08 | Day 08 — බාහිරතා (අවසන්)',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-08',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 08) — බාහිරතා අවසන්.',
    videoUrl: 'https://www.youtube.com/watch?v=C_BVmtC5m7I'
  },
  {
    id: 'rec-2027-dec-l08-d07',
    title: '2027 December — LESSON 08 | Day 07 — බාහිරතා',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-07',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 07) — බාහිරතා.',
    videoUrl: 'https://www.youtube.com/watch?v=uZ7OM92Fl6w'
  },
  {
    id: 'rec-2027-dec-l08-d06',
    title: '2027 December — LESSON 08 | Day 06 — බාහිරතා',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-06',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 06) — බාහිරතා.',
    videoUrl: 'https://www.youtube.com/watch?v=PMl55jnCY90'
  },
  {
    id: 'rec-2027-dec-l08-d05',
    title: '2027 December — LESSON 08 | Day 05',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-05',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 05).',
    videoUrl: 'https://www.youtube.com/watch?v=aYCDGUG9K_A'
  },
  {
    id: 'rec-2027-dec-l08-d04',
    title: '2027 December — LESSON 08 | Day 04 — භාණ්ඩ',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-04',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 04) — භාණ්ඩ.',
    videoUrl: 'https://www.youtube.com/watch?v=TUILbKQPxtE'
  },
  {
    id: 'rec-2027-dec-l08-d03',
    title: '2027 December — LESSON 08 | Day 03',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-03',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 03).',
    videoUrl: 'https://www.youtube.com/watch?v=cMN-1rE-8dE'
  },
  {
    id: 'rec-2027-dec-l08-d02',
    title: '2027 December — LESSON 08 | Day 02',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-02',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 02).',
    videoUrl: 'https://www.youtube.com/watch?v=KMelm6PcK0Q'
  },
  {
    id: 'rec-2027-dec-l08-d01',
    title: '2027 December — LESSON 08 | Day 01',
    batch: 'all',
    month: '2026-12',
    recordedDate: '2026-12-01',
    duration: 'YouTube Video',
    relatedLessonId: 8,
    isFreePreview: true,
    description: '2027 December · Lesson 08 (Day 01). Class schedule: Tue 6:00 PM & Fri 6:30 PM. Lesson 08 PDF: ' + DEC_2027_LESSON08_PDF,
    videoUrl: 'https://www.youtube.com/watch?v=tvndnKgK0Bk'
  }
];

const DEFAULT_RECORDINGS = [
  ...DEC_2027_RECORDINGS,
  {
    id: 'rec-2026-12-2028-l03',
    title: '2028 Theory — Lesson 03 | බදු සහනාධාර හා මිල සීමාකරණය (Part 01)',
    batch: '2028',
    month: '2026-12',
    recordedDate: '2026-12-14',
    duration: '1h 48m',
    relatedLessonId: 3,
    isFreePreview: false,
    description: 'Specific & ad-valorem taxes, consumer & producer tax incidence, and deadweight loss analysis.',
    videoUrl: null
  },
  {
    id: 'rec-2026-12-2027-l07',
    title: '2027 Theory — Lesson 07 | මුදල්, බැංකු හා මිල මට්ටම් (Part 02)',
    batch: '2027',
    month: '2026-12',
    recordedDate: '2026-12-13',
    duration: '2h 05m',
    relatedLessonId: 7,
    isFreePreview: false,
    description: 'Central bank monetary policy tools, money multiplier calculations, and commercial bank credit creation.',
    videoUrl: null
  },
  {
    id: 'rec-2026-12-7teen-g12',
    title: '7teen (මාස 17 econ) — 12 වසර මුල සිට පන්තිය | ආර්ථික විද්‍යාව හැඳින්වීම',
    batch: '7teen',
    month: '2026-12',
    recordedDate: '2026-12-08',
    duration: '1h 35m',
    relatedLessonId: 1,
    isFreePreview: true,
    description: 'Free orientation & Lesson 01 introduction covering scarcity, opportunity cost, and PPC curves.',
    videoUrl: null
  },
  {
    id: 'rec-2026-11-2027-rev',
    title: '2027 Revision — Lesson 02 | ඉල්ලුම, සැපයුම හා නම්‍යතාවය (Past Paper Drill)',
    batch: '2027',
    month: '2026-11',
    recordedDate: '2026-11-26',
    duration: '2h 10m',
    relatedLessonId: 2,
    isFreePreview: false,
    description: 'Price, income, and cross elasticity calculations with structured Part II essay practice.',
    videoUrl: null
  },
  {
    id: 'rec-2026-11-2028-l02',
    title: '2028 Theory — Lesson 02 | වෙළඳපොළ සමතුලිතය හා අතිරික්තය',
    batch: '2028',
    month: '2026-11',
    recordedDate: '2026-11-18',
    duration: '1h 52m',
    relatedLessonId: 2,
    isFreePreview: false,
    description: 'Market equilibrium shifts, consumer surplus, producer surplus, and graphical diagram drills.',
    videoUrl: null
  },
  {
    id: 'rec-2026-10-7teen-g13',
    title: '7teen (මාස 17 econ) — 13 වසර පන්ති | රාජ්‍ය ආර්ථිකය (Lesson 08)',
    batch: '7teen',
    month: '2026-10',
    recordedDate: '2026-10-22',
    duration: '1h 58m',
    relatedLessonId: 8,
    isFreePreview: false,
    description: 'Government revenue, budget deficits, fiscal policy instruments, and public debt management.',
    videoUrl: null
  }
];

export function normalizePhoneNumber(raw) {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.replace(/[\s\-().+]/g, '');
  if (!/^\d+$/.test(cleaned)) return '';
  if (/^94\d{9}$/.test(cleaned)) {
    cleaned = '0' + cleaned.slice(2);
  }
  if (cleaned.length < 9 || cleaned.length > 15) return '';
  return cleaned;
}

export function isValidMonthKey(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function sanitizeHttpsUrl(rawUrl) {
  if (rawUrl == null || String(rawUrl).trim() === '') {
    return null;
  }
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    return parsed.toString();
  } catch (_err) {
    return false;
  }
}

const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };
const DUMMY_PASSWORD_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_PASSWORD_HASH = crypto.scryptSync('econ-campus-timing-dummy', DUMMY_PASSWORD_SALT, 64).toString('hex');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, SCRYPT_OPTIONS).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password, salt, expectedHashHex) {
  if (typeof password !== 'string' || typeof salt !== 'string' || typeof expectedHashHex !== 'string') {
    return false;
  }
  if (!salt || !/^[0-9a-f]+$/i.test(expectedHashHex)) {
    return false;
  }
  const actualBuf = crypto.scryptSync(password, salt, 64, SCRYPT_OPTIONS);
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function safeDecodePathParam(rawSegment) {
  try {
    return decodeURIComponent(rawSegment);
  } catch (_err) {
    return null;
  }
}

function constantTimeStringDigestEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function randomCodeChars(length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function generateResetCode() {
  const raw = randomCodeChars(8);
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function normalizeResetCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function generateRecoveryKey() {
  return `ECON-${randomCodeChars(4)}-${randomCodeChars(4)}-${randomCodeChars(4)}`;
}

export function normalizeRecoveryKey(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function signSessionToken(payload, options = {}) {
  const ttlMs = options.staySignedIn === false ? SHORT_SESSION_TTL_MS : LONG_SESSION_TTL_MS;
  const body = {
    sub: payload.sub,
    role: payload.role,
    exp: Date.now() + ttlMs,
    ...(payload.tv !== undefined ? { tv: payload.tv } : {})
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.role !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch (_err) {
    return null;
  }
}

function parseCookies(req) {
  const header = req && req.headers && typeof req.headers.cookie === 'string' ? req.headers.cookie : '';
  const map = {};
  if (!header) return map;
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) return;
    try {
      map[key] = decodeURIComponent(val);
    } catch (_err) {
      map[key] = val;
    }
  });
  return map;
}

function isHttpsRequest(req) {
  if (!req || !req.headers) return false;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || String(req.headers.origin || '').startsWith('https://');
}

function buildSessionCookieHeader(token, staySignedIn, req) {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    isSecure ? 'SameSite=None' : 'SameSite=Lax'
  ];
  if (staySignedIn !== false) {
    parts.push(`Max-Age=${Math.floor(LONG_SESSION_TTL_MS / 1000)}`);
  }
  if (isSecure) {
    parts.push('Secure', 'Partitioned');
  }
  return parts.join('; ');
}

function buildClearSessionCookieHeader(req) {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isSecure) {
    parts.push('Secure', 'Partitioned');
  }
  return parts.join('; ');
}

const KV_DB_KEY = 'econ_campus:recordings_db_v1';

function sanitizeLibraryOverrides(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  let syllabusUrl = null;
  if (input.syllabusUrl) {
    const validated = sanitizeHttpsUrl(input.syllabusUrl);
    if (validated && typeof validated === 'string') {
      syllabusUrl = validated;
    }
  }

  const lessons = {};
  if (input.lessons && typeof input.lessons === 'object' && !Array.isArray(input.lessons)) {
    for (const [lessonKey, unitVal] of Object.entries(input.lessons)) {
      const lessonId = Number(lessonKey);
      if (!Number.isInteger(lessonId) || lessonId < 1 || lessonId > 12) continue;
      if (!unitVal || typeof unitVal !== 'object' || Array.isArray(unitVal)) continue;
      const cleanUnit = {};
      for (const [resKey, resVal] of Object.entries(unitVal)) {
        if (!VALID_RESOURCE_KEYS.has(resKey)) continue;
        if (!resVal || typeof resVal !== 'object' || Array.isArray(resVal)) continue;
        const cleanUrl = sanitizeHttpsUrl(resVal.url);
        const status = resVal.status === 'coming_soon' ? 'coming_soon' : 'available';
        if (cleanUrl && typeof cleanUrl === 'string') {
          cleanUnit[resKey] = { url: cleanUrl, status };
        } else if (status === 'coming_soon') {
          cleanUnit[resKey] = { url: null, status: 'coming_soon' };
        }
      }
      if (Object.keys(cleanUnit).length > 0) {
        lessons[String(lessonId)] = cleanUnit;
      }
    }
  }

  const archives = {};
  if (input.archives && typeof input.archives === 'object' && !Array.isArray(input.archives)) {
    for (const [archKey, itemsVal] of Object.entries(input.archives)) {
      if (!VALID_ARCHIVE_KEYS.has(archKey) || !Array.isArray(itemsVal)) continue;
      const cleanItems = [];
      for (const item of itemsVal.slice(0, 50)) {
        if (!item || typeof item !== 'object') continue;
        const cleanUrl = sanitizeHttpsUrl(item.url);
        if (!cleanUrl || typeof cleanUrl !== 'string') continue;
        const title = typeof item.title === 'string' ? item.title.trim().slice(0, 120) : '';
        if (!title) continue;
        const year = typeof item.year === 'string' ? item.year.trim().slice(0, 20) : '';
        const id = typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(item.id)
          ? item.id
          : `arch-${crypto.randomUUID().slice(0, 8)}`;
        cleanItems.push({ id, title, url: cleanUrl, year });
      }
      if (cleanItems.length > 0) {
        archives[archKey] = cleanItems;
      }
    }
  }

  return {
    syllabusUrl,
    lessons,
    archives,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : null
  };
}

function validateStrictLibraryOverrides(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'Invalid library links payload.' };
  }

  let syllabusUrl = null;
  if (raw.syllabusUrl !== undefined && raw.syllabusUrl !== null && String(raw.syllabusUrl).trim() !== '') {
    const valid = sanitizeHttpsUrl(raw.syllabusUrl);
    if (valid === false) {
      return { error: 'Full Syllabus PDF URL must be a valid https:// link.' };
    }
    syllabusUrl = valid;
  }

  const lessons = {};
  if (raw.lessons !== undefined) {
    if (!raw.lessons || typeof raw.lessons !== 'object' || Array.isArray(raw.lessons)) {
      return { error: 'Invalid lessons override map.' };
    }
    for (const [lessonKey, unitVal] of Object.entries(raw.lessons)) {
      const lessonId = Number(lessonKey);
      if (!Number.isInteger(lessonId) || lessonId < 1 || lessonId > 12) {
        return { error: `Invalid lesson ID: ${lessonKey}.` };
      }
      if (!unitVal || typeof unitVal !== 'object' || Array.isArray(unitVal)) continue;
      const cleanUnit = {};
      for (const [resKey, resVal] of Object.entries(unitVal)) {
        if (!VALID_RESOURCE_KEYS.has(resKey)) {
          return { error: `Invalid resource key: ${resKey}.` };
        }
        if (!resVal || typeof resVal !== 'object') continue;
        const validUrl = sanitizeHttpsUrl(resVal.url);
        if (validUrl === false) {
          return { error: `Lesson ${lessonId} (${resKey}) URL must be a valid https:// link.` };
        }
        const status = resVal.status === 'coming_soon' ? 'coming_soon' : 'available';
        if (validUrl) {
          cleanUnit[resKey] = { url: validUrl, status };
        } else if (status === 'coming_soon') {
          cleanUnit[resKey] = { url: null, status: 'coming_soon' };
        }
      }
      if (Object.keys(cleanUnit).length > 0) {
        lessons[String(lessonId)] = cleanUnit;
      }
    }
  }

  const archives = {};
  if (raw.archives !== undefined) {
    if (!raw.archives || typeof raw.archives !== 'object' || Array.isArray(raw.archives)) {
      return { error: 'Invalid archives override map.' };
    }
    for (const [archKey, itemsVal] of Object.entries(raw.archives)) {
      if (!VALID_ARCHIVE_KEYS.has(archKey)) {
        return { error: `Invalid archive section: ${archKey}.` };
      }
      if (!Array.isArray(itemsVal)) {
        return { error: `Archive items for ${archKey} must be a list.` };
      }
      const cleanItems = [];
      for (const item of itemsVal.slice(0, 50)) {
        if (!item || typeof item !== 'object') continue;
        const validUrl = sanitizeHttpsUrl(item.url);
        if (validUrl === false || !validUrl) {
          return { error: `Every PDF item in ${archKey} must have a valid https:// link.` };
        }
        const title = typeof item.title === 'string' ? item.title.trim().slice(0, 120) : '';
        if (!title) {
          return { error: `Every PDF item in ${archKey} must include a title.` };
        }
        const year = typeof item.year === 'string' ? item.year.trim().slice(0, 20) : '';
        const id = typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(item.id)
          ? item.id
          : `arch-${crypto.randomUUID().slice(0, 8)}`;
        cleanItems.push({ id, title, url: validUrl, year });
      }
      if (cleanItems.length > 0) {
        archives[archKey] = cleanItems;
      }
    }
  }

  return {
    overrides: {
      syllabusUrl,
      lessons,
      archives,
      updatedAt: new Date().toISOString()
    }
  };
}

function sanitizeStudentProgress(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const completedSet = new Set();
  if (Array.isArray(input.completedIds)) {
    input.completedIds.forEach((id) => {
      const n = Math.floor(Number(id));
      if (n >= 1 && n <= 12) completedSet.add(n);
    });
  }
  const completedIds = Array.from(completedSet).sort((a, b) => a - b);

  const recent = [];
  if (Array.isArray(input.recent)) {
    for (const item of input.recent.slice(0, 6)) {
      if (!item || typeof item !== 'object') continue;
      const lessonId = Math.floor(Number(item.lessonId));
      if (!(lessonId >= 1 && lessonId <= 12)) continue;
      const validUrl = sanitizeHttpsUrl(item.url);
      if (validUrl === false) continue;
      recent.push({
        lessonId,
        lessonCode: typeof item.lessonCode === 'string' ? item.lessonCode.trim().slice(0, 24) : `LESSON ${String(lessonId).padStart(2, '0')}`,
        titleSi: typeof item.titleSi === 'string' ? item.titleSi.trim().slice(0, 120) : '',
        resourceLabel: typeof item.resourceLabel === 'string' ? item.resourceLabel.trim().slice(0, 80) : 'Resource',
        url: validUrl || null
      });
    }
  }

  const mcqAttempts = [];
  if (Array.isArray(input.mcqAttempts)) {
    for (const att of input.mcqAttempts.slice(0, 10)) {
      if (!att || typeof att !== 'object') continue;
      const total = Math.floor(Number(att.total));
      const score = Math.floor(Number(att.score));
      if (!(total > 0 && total <= 100)) continue;
      if (!(score >= 0 && score <= total)) continue;
      const percentage = Math.max(0, Math.min(100, Math.round((score / total) * 100)));
      const gradeBand = ['A', 'B', 'C', 'S', 'W'].includes(att.gradeBand) ? att.gradeBand : (
        percentage >= 75 ? 'A' : percentage >= 65 ? 'B' : percentage >= 55 ? 'C' : percentage >= 35 ? 'S' : 'W'
      );
      mcqAttempts.push({
        id: typeof att.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(att.id) ? att.id : `att-${Date.now()}-${mcqAttempts.length}`,
        mode: att.mode === 'lesson-drill' ? 'lesson-drill' : 'full-50',
        lessonId: att.lessonId != null && Number.isInteger(Number(att.lessonId)) ? Number(att.lessonId) : null,
        title: typeof att.title === 'string' ? att.title.trim().slice(0, 100) : 'MCQ Quiz',
        score,
        total,
        percentage,
        gradeBand,
        durationSec: Math.max(0, Math.min(86400, Math.floor(Number(att.durationSec) || 0))),
        autoSubmitted: Boolean(att.autoSubmitted),
        completedAt: typeof att.completedAt === 'string' ? att.completedAt.slice(0, 40) : new Date().toISOString()
      });
    }
  }

  const validPlannerStatuses = new Set(['not_started', 'in_progress', 'revised', 'mastered']);
  const rawPlanner = input.planner && typeof input.planner === 'object' ? input.planner : {};
  let weeklyHours = Math.round(Number(rawPlanner.weeklyHours));
  if (!Number.isFinite(weeklyHours) || weeklyHours < 1) weeklyHours = 12;
  if (weeklyHours > 80) weeklyHours = 80;

  const unitStatuses = {};
  const rawStatuses = rawPlanner.unitStatuses && typeof rawPlanner.unitStatuses === 'object' ? rawPlanner.unitStatuses : {};
  for (let i = 1; i <= 12; i += 1) {
    const key = String(i);
    unitStatuses[key] = validPlannerStatuses.has(rawStatuses[key]) ? rawStatuses[key] : 'not_started';
  }

  const plannerTasks = [];
  if (Array.isArray(rawPlanner.tasks)) {
    for (const task of rawPlanner.tasks.slice(0, 20)) {
      if (!task || typeof task !== 'object') continue;
      const text = typeof task.text === 'string' ? task.text.trim().slice(0, 140) : '';
      if (!text) continue;
      const id = typeof task.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(task.id)
        ? task.id
        : `task-${plannerTasks.length + 1}`;
      plannerTasks.push({ id, text, done: Boolean(task.done) });
    }
  }

  const planner = {
    weeklyHours,
    unitStatuses,
    notes: typeof rawPlanner.notes === 'string' ? rawPlanner.notes.slice(0, 1200) : '',
    tasks: plannerTasks,
    updatedAt: typeof rawPlanner.updatedAt === 'string' ? rawPlanner.updatedAt.slice(0, 40) : new Date().toISOString()
  };

  const masteredSet = new Set();
  if (Array.isArray(input.masteredFlashcards)) {
    for (const cardId of input.masteredFlashcards) {
      if (typeof cardId !== 'string') continue;
      const cleanId = cardId.trim();
      if (/^[a-zA-Z0-9_-]{1,32}$/.test(cleanId)) {
        masteredSet.add(cleanId);
        if (masteredSet.size >= 100) break;
      }
    }
  }
  const masteredFlashcards = Array.from(masteredSet);

  const studyDaysSet = new Set();
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (Array.isArray(input.studyDays)) {
    for (const day of input.studyDays) {
      if (typeof day === 'string' && dateRe.test(day.trim())) {
        studyDaysSet.add(day.trim());
        if (studyDaysSet.size >= 90) break;
      }
    }
  }
  const studyDays = Array.from(studyDaysSet).sort((a, b) => b.localeCompare(a));

  const missedSet = new Set();
  if (Array.isArray(input.missedQuestionIds)) {
    for (const qid of input.missedQuestionIds) {
      const n = Math.floor(Number(qid));
      if (Number.isFinite(n) && n >= 1 && n <= 500) {
        missedSet.add(n);
        if (missedSet.size >= 200) break;
      }
    }
  }
  const missedQuestionIds = Array.from(missedSet);

  const recordingBookmarks = {};
  if (input.recordingBookmarks && typeof input.recordingBookmarks === 'object' && !Array.isArray(input.recordingBookmarks)) {
    const recKeys = Object.keys(input.recordingBookmarks).slice(0, 60);
    for (const recKey of recKeys) {
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(recKey)) continue;
      const rawList = input.recordingBookmarks[recKey];
      if (!Array.isArray(rawList)) continue;
      const cleanList = [];
      const seenBm = new Set();
      for (const bm of rawList) {
        if (!bm || typeof bm !== 'object') continue;
        const bmId = typeof bm.id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(bm.id.trim())
          ? bm.id.trim()
          : `bm-${cleanList.length + 1}`;
        if (seenBm.has(bmId)) continue;
        const sec = Math.floor(Number(bm.seconds));
        if (!Number.isFinite(sec) || sec < 0 || sec > 86400) continue;
        const label = typeof bm.label === 'string' ? bm.label.trim().slice(0, 80) : '';
        seenBm.add(bmId);
        cleanList.push({
          id: bmId,
          seconds: sec,
          label: label || 'Bookmark',
          createdAt: typeof bm.createdAt === 'string' ? bm.createdAt.slice(0, 40) : ''
        });
        if (cleanList.length >= 30) break;
      }
      if (cleanList.length > 0) {
        cleanList.sort((a, b) => a.seconds - b.seconds);
        recordingBookmarks[recKey] = cleanList;
      }
    }
  }

  return {
    completedIds,
    recent,
    mcqAttempts,
    planner,
    masteredFlashcards,
    studyDays,
    missedQuestionIds,
    recordingBookmarks,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : new Date().toISOString()
  };
}

function sanitizeSiteSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const n = input.notice && typeof input.notice === 'object' ? input.notice : {};
  const b = input.bankDetails && typeof input.bankDetails === 'object' ? input.bankDetails : {};
  const validActionUrl = sanitizeHttpsUrl(n.actionUrl);
  const tone = n.tone === 'success' || n.tone === 'warning' ? n.tone : 'info';

  return {
    notice: {
      enabled: Boolean(n.enabled),
      title: typeof n.title === 'string' ? n.title.trim().slice(0, 100) : '',
      message: typeof n.message === 'string' ? n.message.trim().slice(0, 320) : '',
      tone,
      actionLabel: typeof n.actionLabel === 'string' ? n.actionLabel.trim().slice(0, 40) : '',
      actionUrl: typeof validActionUrl === 'string' ? validActionUrl : ''
    },
    bankDetails: {
      bankName: typeof b.bankName === 'string' ? b.bankName.trim().slice(0, 80) : '',
      branch: typeof b.branch === 'string' ? b.branch.trim().slice(0, 80) : '',
      accountName: typeof b.accountName === 'string' ? b.accountName.trim().slice(0, 100) : '',
      accountNumber: typeof b.accountNumber === 'string' ? b.accountNumber.trim().slice(0, 40) : '',
      feeNote: typeof b.feeNote === 'string' ? b.feeNote.trim().slice(0, 120) : '',
      instructions: typeof b.instructions === 'string' ? b.instructions.trim().slice(0, 320) : ''
    },
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt.slice(0, 40) : ''
  };
}

function validateStrictSiteSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const n = input.notice && typeof input.notice === 'object' ? input.notice : {};
  const b = input.bankDetails && typeof input.bankDetails === 'object' ? input.bankDetails : {};

  const actionUrlCheck = sanitizeHttpsUrl(n.actionUrl);
  if (actionUrlCheck === false) {
    return { error: 'Notice action link must be a valid https:// URL.' };
  }

  const title = typeof n.title === 'string' ? n.title.trim().slice(0, 100) : '';
  if (Boolean(n.enabled) && !title) {
    return { error: 'Enter a notice title before enabling the Live Class Notice.' };
  }

  const tone = n.tone === 'success' || n.tone === 'warning' ? n.tone : 'info';

  return {
    settings: {
      notice: {
        enabled: Boolean(n.enabled),
        title,
        message: typeof n.message === 'string' ? n.message.trim().slice(0, 320) : '',
        tone,
        actionLabel: typeof n.actionLabel === 'string' ? n.actionLabel.trim().slice(0, 40) : '',
        actionUrl: typeof actionUrlCheck === 'string' ? actionUrlCheck : ''
      },
      bankDetails: {
        bankName: typeof b.bankName === 'string' ? b.bankName.trim().slice(0, 80) : '',
        branch: typeof b.branch === 'string' ? b.branch.trim().slice(0, 80) : '',
        accountName: typeof b.accountName === 'string' ? b.accountName.trim().slice(0, 100) : '',
        accountNumber: typeof b.accountNumber === 'string' ? b.accountNumber.trim().slice(0, 40) : '',
        feeNote: typeof b.feeNote === 'string' ? b.feeNote.trim().slice(0, 120) : '',
        instructions: typeof b.instructions === 'string' ? b.instructions.trim().slice(0, 320) : ''
      },
      updatedAt: new Date().toISOString()
    }
  };
}

function sanitizeTimetableOverrides(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const rawBatches = Array.isArray(input.batches) ? input.batches : [];
  const seen = new Set();
  const batches = [];

  for (const b of rawBatches) {
    if (!b || typeof b !== 'object') continue;
    const id = String(b.id || '').trim();
    if (!VALID_BATCHES.has(id) || seen.has(id)) continue;
    const validZoom = sanitizeHttpsUrl(b.zoomUrl);
    const sections = [];
    if (Array.isArray(b.sections)) {
      for (const sec of b.sections.slice(0, 8)) {
        if (!sec || typeof sec !== 'object') continue;
        const items = Array.isArray(sec.items)
          ? sec.items
              .map((item) => (typeof item === 'string' ? item.trim().slice(0, 160) : ''))
              .filter(Boolean)
              .slice(0, 12)
          : [];
        if (items.length === 0) continue;
        sections.push({
          title: typeof sec.title === 'string' ? sec.title.trim().slice(0, 80) : 'Class Schedule',
          divided: Boolean(sec.divided),
          bulleted: Boolean(sec.bulleted),
          items
        });
      }
    }
    seen.add(id);
    batches.push({
      id,
      mode: typeof b.mode === 'string' ? b.mode.trim().slice(0, 40) : '',
      platform: typeof b.platform === 'string' ? b.platform.trim().slice(0, 40) : '',
      batchTitle: typeof b.batchTitle === 'string' ? b.batchTitle.trim().slice(0, 80) : '',
      zoomUrl: typeof validZoom === 'string' ? validZoom : '',
      sections
    });
  }

  return {
    batches,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt.slice(0, 40) : ''
  };
}

function validateStrictTimetableOverrides(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'Invalid timetable payload.' };
  }
  const rawBatches = raw.batches === undefined ? [] : raw.batches;
  if (!Array.isArray(rawBatches)) {
    return { error: 'Timetable batches must be a list.' };
  }
  const seen = new Set();
  const batches = [];

  for (const b of rawBatches) {
    if (!b || typeof b !== 'object') continue;
    const id = String(b.id || '').trim();
    if (!VALID_BATCHES.has(id)) {
      return { error: `Invalid batch ID: ${id}. Must be 2028, 2027, or 7teen.` };
    }
    if (seen.has(id)) continue;

    const zoomCheck = sanitizeHttpsUrl(b.zoomUrl);
    if (zoomCheck === false) {
      return { error: `Zoom link for batch ${id} must be a valid https:// URL.` };
    }

    const sections = [];
    if (b.sections !== undefined) {
      if (!Array.isArray(b.sections)) {
        return { error: `Sections for batch ${id} must be a list.` };
      }
      for (const sec of b.sections.slice(0, 8)) {
        if (!sec || typeof sec !== 'object') continue;
        const items = Array.isArray(sec.items)
          ? sec.items
              .map((item) => (typeof item === 'string' ? item.trim().slice(0, 160) : ''))
              .filter(Boolean)
              .slice(0, 12)
          : [];
        if (items.length === 0) continue;
        sections.push({
          title: typeof sec.title === 'string' ? sec.title.trim().slice(0, 80) : 'Class Schedule',
          divided: Boolean(sec.divided),
          bulleted: Boolean(sec.bulleted),
          items
        });
      }
    }

    seen.add(id);
    batches.push({
      id,
      mode: typeof b.mode === 'string' ? b.mode.trim().slice(0, 40) : '',
      platform: typeof b.platform === 'string' ? b.platform.trim().slice(0, 40) : '',
      batchTitle: typeof b.batchTitle === 'string' ? b.batchTitle.trim().slice(0, 80) : '',
      zoomUrl: typeof zoomCheck === 'string' ? zoomCheck : '',
      sections
    });
  }

  return {
    overrides: {
      batches,
      updatedAt: new Date().toISOString()
    }
  };
}

function validateSlipImageDataUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > SLIP_MAX_DATA_URL_LENGTH) return false;
  const match = trimmed.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return false;
  }
  const declaredType = match[1];
  const headerSlice = match[2].slice(0, 32);
  let bytes;
  try {
    bytes = Buffer.from(headerSlice, 'base64');
  } catch (_err) {
    return false;
  }
  if (bytes.length < 12) return false;
  if (declaredType === 'jpeg') {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return false;
  } else if (declaredType === 'png') {
    if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return false;
  } else if (declaredType === 'webp') {
    const riff = bytes.slice(0, 4).toString('ascii');
    const webp = bytes.slice(8, 12).toString('ascii');
    if (riff !== 'RIFF' || webp !== 'WEBP') return false;
  }
  return trimmed;
}

function sanitizePaymentSlip(slip, studentMap) {
  if (!slip || typeof slip !== 'object') return null;
  const stu = studentMap ? studentMap.get(slip.studentPhone) : null;
  return {
    id: slip.id,
    studentPhone: slip.studentPhone,
    studentName: (stu && stu.name) || slip.studentName || 'Student',
    batch: (stu && stu.batch) || slip.batch || '',
    month: slip.month,
    amount: typeof slip.amount === 'string' ? slip.amount : '',
    note: typeof slip.note === 'string' ? slip.note : '',
    slipDataUrl: typeof slip.slipDataUrl === 'string' ? slip.slipDataUrl : null,
    status: VALID_SLIP_STATUSES.has(slip.status) ? slip.status : 'pending',
    adminNote: typeof slip.adminNote === 'string' ? slip.adminNote : '',
    submittedAt: slip.submittedAt,
    reviewedAt: slip.reviewedAt || null
  };
}

function createInitialDb() {
  return {
    adminAuth: null,
    students: [],
    recordings: DEFAULT_RECORDINGS.map((rec) => ({ ...rec })),
    appliedSeeds: [SEED_2027_DEC_ID, SEED_2027_DEC_FREE_ALL_ID],
    adSettings: sanitizeAdSettings(null),
    paymentSlips: [],
    libraryOverrides: sanitizeLibraryOverrides(null),
    siteSettings: sanitizeSiteSettings(null),
    timetableOverrides: sanitizeTimetableOverrides(null)
  };
}

function normalizeLoadedDb(parsed) {
  const recordings = Array.isArray(parsed && parsed.recordings)
    ? parsed.recordings
    : DEFAULT_RECORDINGS.map((rec) => ({ ...rec }));
  const appliedSeeds = Array.isArray(parsed && parsed.appliedSeeds)
    ? parsed.appliedSeeds.filter((s) => typeof s === 'string')
    : [];
  let migrated = false;

  if (!appliedSeeds.includes(SEED_2027_DEC_ID)) {
    const existingIds = new Set(recordings.map((r) => r && r.id).filter(Boolean));
    const existingUrls = new Set(recordings.map((r) => r && r.videoUrl).filter(Boolean));
    const missing = DEC_2027_RECORDINGS.filter(
      (rec) => !existingIds.has(rec.id) && !existingUrls.has(rec.videoUrl)
    ).map((rec) => ({ ...rec }));
    if (missing.length > 0) {
      recordings.unshift(...missing);
    }
    appliedSeeds.push(SEED_2027_DEC_ID);
    migrated = true;
  }

  if (!appliedSeeds.includes(SEED_2027_DEC_FREE_ALL_ID)) {
    const targetIds = new Set(DEC_2027_RECORDINGS.map((r) => r.id));
    recordings.forEach((rec) => {
      if (rec && targetIds.has(rec.id)) {
        rec.batch = 'all';
        rec.isFreePreview = true;
      }
    });
    appliedSeeds.push(SEED_2027_DEC_FREE_ALL_ID);
    migrated = true;
  }

  return {
    adminAuth: parsed && parsed.adminAuth ? parsed.adminAuth : null,
    students: Array.isArray(parsed && parsed.students) ? parsed.students : [],
    recordings,
    appliedSeeds,
    adSettings: sanitizeAdSettings(parsed && parsed.adSettings),
    paymentSlips: Array.isArray(parsed && parsed.paymentSlips) ? parsed.paymentSlips : [],
    libraryOverrides: sanitizeLibraryOverrides(parsed && parsed.libraryOverrides),
    siteSettings: sanitizeSiteSettings(parsed && parsed.siteSettings),
    timetableOverrides: sanitizeTimetableOverrides(parsed && parsed.timetableOverrides),
    _migrated: migrated
  };
}

function getKvRestConfig() {
  const url = String(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = String(process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  const requireHttps = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  const validScheme = requireHttps ? /^https:\/\//i.test(url) : /^https?:\/\//i.test(url);
  if (url && token && validScheme) {
    return { url, token };
  }
  return null;
}

const BACKUP_RETENTION_DAYS = 14;
const KV_BACKUP_KEY_PREFIX = 'econ_campus:recordings_db_backup_';
const KV_BACKUP_TTL_SECONDS = BACKUP_RETENTION_DAYS * 24 * 60 * 60;

function getUtcDateStamp() {
  return new Date().toISOString().slice(0, 10);
}

function getClientIp(req) {
  if (!req || !req.headers) return 'unknown';
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (fwd) return fwd.slice(0, 64);
  if (req.socket && typeof req.socket.remoteAddress === 'string') {
    return req.socket.remoteAddress.slice(0, 64);
  }
  return 'unknown';
}

function createRateLimiter() {
  const buckets = new Map();
  const MAX_BUCKETS = 5000;

  function check(key, maxHits, windowMs) {
    const now = Date.now();
    if (buckets.size > MAX_BUCKETS) {
      for (const [k, entry] of buckets.entries()) {
        if (entry.resetAt <= now) buckets.delete(k);
      }
      if (buckets.size > MAX_BUCKETS) {
        buckets.clear();
      }
    }
    let entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    if (entry.count >= maxHits) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      return { allowed: false, retryAfterSec };
    }
    entry.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }

  return { check };
}

function isSameOriginOrCustomHeader(req) {
  if (!req || !req.headers) return false;
  const xrw = String(req.headers['x-requested-with'] || '').trim();
  if (xrw === 'EconCampus') return true;
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch (_err) {
    return false;
  }
}

export function createRecordingsService(baseDir, options = {}) {
  const dataDir = path.join(baseDir, 'server-data');
  const dbPath = path.join(dataDir, 'recordings-db.json');
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  async function runKvCommand(kvConfig, commandParts) {
    let response;
    try {
      response = await fetchImpl(kvConfig.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${kvConfig.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(commandParts)
      });
    } catch (_err) {
      throw Object.assign(new Error('Could not reach cloud storage. Check UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.'), { statusCode: 503 });
    }
    if (!response.ok) {
      throw Object.assign(new Error(`Cloud storage request failed (${response.status}).`), { statusCode: 503 });
    }
    const payload = await response.json();
    if (payload && payload.error) {
      throw Object.assign(new Error('Cloud storage error.'), { statusCode: 503 });
    }
    return payload ? payload.result : null;
  }

  function getStorageMode() {
    if (getKvRestConfig()) return 'kv';
    if (process.env.VERCEL === '1') return 'ephemeral';
    return 'file';
  }

  async function ensureDbLoaded() {
    const kvConfig = getKvRestConfig();
    if (kvConfig) {
      const raw = await runKvCommand(kvConfig, ['GET', KV_DB_KEY]);
      if (!raw) {
        const initial = createInitialDb();
        await runKvCommand(kvConfig, ['SET', KV_DB_KEY, JSON.stringify(initial)]);
        return initial;
      }
      try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const db = normalizeLoadedDb(parsed);
        if (db._migrated) {
          delete db._migrated;
          await runKvCommand(kvConfig, ['SET', KV_DB_KEY, JSON.stringify(db)]);
        } else {
          delete db._migrated;
        }
        return db;
      } catch (_err) {
        return createInitialDb();
      }
    }

    if (process.env.VERCEL === '1') {
      return createInitialDb();
    }

    try {
      fs.mkdirSync(dataDir, { recursive: true });
      if (!fs.existsSync(dbPath)) {
        const initial = createInitialDb();
        await writeDb(initial);
        return initial;
      }
      const raw = fs.readFileSync(dbPath, 'utf8');
      const db = normalizeLoadedDb(JSON.parse(raw));
      if (db._migrated) {
        delete db._migrated;
        try {
          await writeDb(db);
        } catch (_writeErr) {
          // Ignore write failures during read-only load
        }
      } else {
        delete db._migrated;
      }
      return db;
    } catch (_err) {
      return createInitialDb();
    }
  }

  const backupsDir = path.join(dataDir, 'backups');
  const rateLimiter = createRateLimiter();
  let lastBackupDate = '';

  function pruneOldLocalBackups() {
    try {
      if (!fs.existsSync(backupsDir)) return;
      const files = fs.readdirSync(backupsDir)
        .filter((f) => /^recordings-db-\d{4}-\d{2}-\d{2}\.json$/.test(f))
        .sort()
        .reverse();
      files.slice(BACKUP_RETENTION_DAYS).forEach((oldFile) => {
        try {
          fs.unlinkSync(path.join(backupsDir, oldFile));
        } catch (_err) {}
      });
    } catch (_err) {}
  }

  async function runDailyBackup(optionalDb = null, { force = false } = {}) {
    const dateStamp = getUtcDateStamp();
    if (!force && lastBackupDate === dateStamp) {
      return { ok: true, skipped: true, dateStamp };
    }
    const db = optionalDb || await ensureDbLoaded();
    const snapshot = JSON.stringify({
      backupCreatedAt: new Date().toISOString(),
      backupDate: dateStamp,
      data: db
    });

    const kvConfig = getKvRestConfig();
    if (kvConfig) {
      const backupKey = `${KV_BACKUP_KEY_PREFIX}${dateStamp}`;
      await runKvCommand(kvConfig, ['SETEX', backupKey, String(KV_BACKUP_TTL_SECONDS), snapshot]);
      lastBackupDate = dateStamp;
      return { ok: true, storage: 'kv', dateStamp, key: backupKey };
    }

    if (process.env.VERCEL === '1') {
      return { ok: false, storage: 'ephemeral', dateStamp };
    }

    try {
      fs.mkdirSync(backupsDir, { recursive: true, mode: 0o700 });
      try { fs.chmodSync(dataDir, 0o700); } catch (_err) {}
      try { fs.chmodSync(backupsDir, 0o700); } catch (_err) {}
      const targetPath = path.join(backupsDir, `recordings-db-${dateStamp}.json`);
      if (!force && fs.existsSync(targetPath)) {
        lastBackupDate = dateStamp;
        return { ok: true, skipped: true, storage: 'file', dateStamp };
      }
      const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, snapshot, { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, targetPath);
      pruneOldLocalBackups();
      lastBackupDate = dateStamp;
      return { ok: true, storage: 'file', dateStamp };
    } catch (_err) {
      return { ok: false, storage: 'file', dateStamp };
    }
  }

  async function writeDb(db) {
    const kvConfig = getKvRestConfig();
    if (kvConfig) {
      await runKvCommand(kvConfig, ['SET', KV_DB_KEY, JSON.stringify(db)]);
      runDailyBackup(db).catch(() => {});
      return;
    }

    if (process.env.VERCEL === '1') {
      throw Object.assign(
        new Error('Cloud database storage is not connected on this host yet.'),
        { statusCode: 503 }
      );
    }

    try {
      fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
      try { fs.chmodSync(dataDir, 0o700); } catch (_err) {}
      const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, dbPath);
      runDailyBackup(db).catch(() => {});
    } catch (err) {
      if (err && (err.code === 'EROFS' || err.code === 'EACCES' || err.code === 'EPERM')) {
        throw Object.assign(
          new Error('Database storage is temporarily read-only.'),
          { statusCode: 503 }
        );
      }
      throw err;
    }
  }

  function getEnvAdminPasscode() {
    return typeof process.env.ECON_ADMIN_PASSCODE === 'string'
      ? process.env.ECON_ADMIN_PASSCODE.trim()
      : '';
  }

  function getEnvAdminRecoveryKey() {
    return typeof process.env.ECON_ADMIN_RECOVERY_KEY === 'string'
      ? process.env.ECON_ADMIN_RECOVERY_KEY.trim()
      : '';
  }

  function isAdminConfigured(db) {
    return Boolean(getEnvAdminPasscode() || (db.adminAuth && db.adminAuth.hash && db.adminAuth.salt));
  }

  function verifyAdminPasscode(db, rawPassword) {
    if (typeof rawPassword !== 'string' || !rawPassword) return false;
    const trimmed = rawPassword.trim();
    const envPasscode = getEnvAdminPasscode();
    if (envPasscode) {
      if (constantTimeStringDigestEqual(rawPassword, envPasscode)) return true;
      if (trimmed && trimmed !== rawPassword && constantTimeStringDigestEqual(trimmed, envPasscode)) return true;
      return false;
    }
    if (db.adminAuth && db.adminAuth.salt && db.adminAuth.hash) {
      if (verifyPassword(rawPassword, db.adminAuth.salt, db.adminAuth.hash)) return true;
      if (trimmed && trimmed !== rawPassword && verifyPassword(trimmed, db.adminAuth.salt, db.adminAuth.hash)) return true;
    }
    return false;
  }

  function sendJson(res, statusCode, payload, extraHeaders = {}) {
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Permitted-Cross-Domain-Policies': 'none',
      ...extraHeaders
    });
    res.end(JSON.stringify(payload));
  }

  function readJsonBody(req, maxBytes = 64 * 1024) {
    if (req.body !== undefined) {
      if (req.body === null) return Promise.resolve({});
      if (typeof req.body === 'string') {
        if (!req.body.trim()) return Promise.resolve({});
        if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
          return Promise.reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        }
        try {
          const parsed = JSON.parse(req.body);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return Promise.reject(Object.assign(new Error('Invalid JSON object'), { statusCode: 400 }));
          }
          return Promise.resolve(parsed);
        } catch (_err) {
          return Promise.reject(Object.assign(new Error('Malformed JSON body'), { statusCode: 400 }));
        }
      }
      if (typeof req.body === 'object' && !Array.isArray(req.body)) {
        try {
          if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > maxBytes) {
            return Promise.reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
          }
        } catch (_err) {
          return Promise.reject(Object.assign(new Error('Invalid JSON object'), { statusCode: 400 }));
        }
        return Promise.resolve(req.body);
      }
      return Promise.reject(Object.assign(new Error('Invalid JSON object'), { statusCode: 400 }));
    }

    return new Promise((resolve, reject) => {
      let totalBytes = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > maxBytes) {
          reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (chunks.length === 0) {
          resolve({});
          return;
        }
        try {
          const text = Buffer.concat(chunks).toString('utf8');
          const parsed = JSON.parse(text);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            reject(Object.assign(new Error('Invalid JSON object'), { statusCode: 400 }));
            return;
          }
          resolve(parsed);
        } catch (_err) {
          reject(Object.assign(new Error('Malformed JSON body'), { statusCode: 400 }));
        }
      });
      req.on('error', () => {
        reject(Object.assign(new Error('Request stream error'), { statusCode: 400 }));
      });
    });
  }

  function getAdminTokenVersion(db) {
    const envVer = getEnvAdminTokenVersion();
    if (envVer) return envVer;
    return Number(db && db.adminAuth && db.adminAuth.tokenVersion) || 1;
  }

  function getStudentTokenVersion(student) {
    return Number(student && student.tokenVersion) || 1;
  }

  function authenticateRequest(req, db, { checkCsrf = false } = {}) {
    const header = req && req.headers && typeof req.headers.authorization === 'string'
      ? req.headers.authorization
      : '';
    let token = '';
    let usedCookie = false;
    if (header.startsWith('Bearer ')) {
      const bearer = header.slice(7).trim();
      if (bearer && bearer !== '__cookie__') {
        token = bearer;
      }
    }
    if (!token) {
      const cookies = parseCookies(req);
      if (cookies[SESSION_COOKIE_NAME]) {
        token = cookies[SESSION_COOKIE_NAME];
        usedCookie = true;
      }
    }
    if (!token) return null;

    if (checkCsrf && usedCookie && req.method && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (!isSameOriginOrCustomHeader(req)) {
        return { csrfError: true };
      }
    }

    const session = verifySessionToken(token);
    if (!session) return null;

    if (session.role === 'admin') {
      const expectedTv = getAdminTokenVersion(db);
      if (session.tv !== undefined && session.tv !== expectedTv) {
        return null;
      }
      return { role: 'admin', sub: 'admin', name: 'Teacher Admin' };
    }

    if (session.role === 'student') {
      const student = db.students.find((s) => s.phone === session.sub);
      if (!student) return null;
      const expectedTv = getStudentTokenVersion(student);
      if (session.tv !== undefined && session.tv !== expectedTv) {
        return null;
      }
      return {
        role: 'student',
        sub: student.phone,
        name: student.name,
        phone: student.phone,
        batch: student.batch,
        paidMonths: Array.isArray(student.paidMonths) ? student.paidMonths : []
      };
    }

    return null;
  }

  function requireAuth(req, res, db, requiredRole = null) {
    const authUser = authenticateRequest(req, db, { checkCsrf: true });
    if (authUser && authUser.csrfError) {
      sendJson(res, 403, { error: 'Cross-site request blocked.' });
      return null;
    }
    if (!authUser) {
      sendJson(res, 401, { error: 'Authentication required.' });
      return null;
    }
    if (requiredRole && authUser.role !== requiredRole) {
      sendJson(res, 403, { error: requiredRole === 'admin' ? 'Teacher Admin access required.' : 'Student account required.' });
      return null;
    }
    return authUser;
  }

  function sanitizeStudent(student) {
    const hasActiveResetCode = Boolean(
      student.resetCodeHash &&
      student.resetCodeSalt &&
      typeof student.resetCodeExpiresAt === 'number' &&
      student.resetCodeExpiresAt > Date.now()
    );
    return {
      phone: student.phone,
      name: student.name,
      batch: student.batch,
      paidMonths: Array.isArray(student.paidMonths) ? student.paidMonths : [],
      createdAt: student.createdAt,
      hasActiveResetCode,
      resetCodeExpiresAt: hasActiveResetCode ? new Date(student.resetCodeExpiresAt).toISOString() : null
    };
  }

  function buildRecordingsResponse(db, authUser) {
    const isAdmin = authUser.role === 'admin';
    const paidMonths = isAdmin ? [] : (authUser.paidMonths || []);

    const items = db.recordings.map((rec) => {
      const unlocked = isAdmin || rec.isFreePreview === true || paidMonths.includes(rec.month);
      return {
        id: rec.id,
        title: rec.title,
        batch: rec.batch,
        month: rec.month,
        recordedDate: rec.recordedDate,
        duration: rec.duration,
        relatedLessonId: rec.relatedLessonId || null,
        isFreePreview: Boolean(rec.isFreePreview),
        description: rec.description || '',
        unlocked,
        videoUrl: unlocked ? (rec.videoUrl || null) : null
      };
    });

    const availableMonths = Array.from(new Set(db.recordings.map((r) => r.month)))
      .filter(isValidMonthKey)
      .sort((a, b) => b.localeCompare(a));

    const pendingSlipsCount = isAdmin
      ? (Array.isArray(db.paymentSlips) ? db.paymentSlips.filter((s) => s && s.status === 'pending').length : 0)
      : undefined;

    return {
      user: isAdmin
        ? { role: 'admin', name: 'Teacher Admin' }
        : {
            role: 'student',
            name: authUser.name,
            phone: authUser.phone,
            batch: authUser.batch,
            paidMonths
          },
      availableMonths,
      recordings: items,
      students: isAdmin ? db.students.map(sanitizeStudent) : undefined,
      adSettings: isAdmin ? sanitizeAdSettings(db.adSettings) : undefined,
      libraryOverrides: isAdmin ? sanitizeLibraryOverrides(db.libraryOverrides) : undefined,
      siteSettings: isAdmin ? sanitizeSiteSettings(db.siteSettings) : undefined,
      timetableOverrides: isAdmin ? sanitizeTimetableOverrides(db.timetableOverrides) : undefined,
      pendingSlipsCount
    };
  }

  async function handleApiRequest(req, res, rawUrlPath) {
    const urlPath = String(rawUrlPath || '/').split('?')[0];
    try {
      const clientIp = getClientIp(req);
      const generalLimit = rateLimiter.check(`api:${clientIp}`, 120, 60 * 1000);
      if (!generalLimit.allowed) {
        sendJson(res, 429, { error: 'Too many requests. Please slow down and try again shortly.' }, { 'Retry-After': String(generalLimit.retryAfterSec) });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/cron/backup') {
        const cronSecret = typeof process.env.CRON_SECRET === 'string' ? process.env.CRON_SECRET.trim() : '';
        if (!cronSecret) {
          sendJson(res, 503, { error: 'Daily backup secret is not configured.' });
          return;
        }
        const authHeader = String(req.headers && req.headers.authorization ? req.headers.authorization : '');
        const expected = `Bearer ${cronSecret}`;
        if (!constantTimeStringDigestEqual(authHeader, expected)) {
          sendJson(res, 401, { error: 'Unauthorized.' });
          return;
        }
        const loaded = await ensureDbLoaded();
        const result = await runDailyBackup(loaded, { force: true });
        sendJson(res, result.ok ? 200 : 503, { ok: result.ok, dateStamp: result.dateStamp });
        return;
      }

      const maxBodyBytes = (req.method === 'POST' && urlPath === '/api/student/slips')
        ? SLIP_MAX_BODY_BYTES
        : (req.method === 'PUT' && urlPath === '/api/admin/library/links')
          ? 256 * 1024
          : 64 * 1024;
      const bodyPromise = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH'
        ? readJsonBody(req, maxBodyBytes)
        : Promise.resolve({});
      bodyPromise.catch(() => {});

      if (req.method === 'GET' && urlPath === '/api/recordings/status') {
        let loadedDb = createInitialDb();
        let storageError = false;
        try {
          loadedDb = await ensureDbLoaded();
        } catch (_err) {
          storageError = true;
        }
        sendJson(res, 200, {
          adminConfigured: isAdminConfigured(loadedDb),
          usingEnvPasscode: Boolean(getEnvAdminPasscode()),
          hasRecoveryKey: Boolean((loadedDb.adminAuth && loadedDb.adminAuth.recoveryHash) || getEnvAdminRecoveryKey()),
          ...(storageError ? { storageError: true } : {})
        });
        return;
      }

      const db = await ensureDbLoaded();

      if (req.method === 'GET' && urlPath === '/api/ads/settings') {
        sendJson(res, 200, { settings: sanitizeAdSettings(db.adSettings) });
        return;
      }

      if (req.method === 'PUT' && urlPath === '/api/admin/ads/settings') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        const body = await bodyPromise;
        const incoming = body && typeof body === 'object' && body.settings ? body.settings : body;
        db.adSettings = sanitizeAdSettings(incoming);
        await writeDb(db);
        sendJson(res, 200, { settings: db.adSettings });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/library/links') {
        sendJson(res, 200, { overrides: sanitizeLibraryOverrides(db.libraryOverrides) });
        return;
      }

      if (req.method === 'PUT' && urlPath === '/api/admin/library/links') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        const body = await bodyPromise;
        const incoming = body && typeof body === 'object' && body.overrides ? body.overrides : body;
        const validated = validateStrictLibraryOverrides(incoming);
        if (validated.error) {
          sendJson(res, 400, { error: validated.error });
          return;
        }
        db.libraryOverrides = validated.overrides;
        await writeDb(db);
        sendJson(res, 200, { overrides: db.libraryOverrides });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/site/settings') {
        sendJson(res, 200, { settings: sanitizeSiteSettings(db.siteSettings) });
        return;
      }

      if (req.method === 'PUT' && urlPath === '/api/admin/site/settings') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        const body = await bodyPromise;
        const incoming = body && typeof body === 'object' && body.settings ? body.settings : body;
        const validated = validateStrictSiteSettings(incoming);
        if (validated.error) {
          sendJson(res, 400, { error: validated.error });
          return;
        }
        db.siteSettings = validated.settings;
        await writeDb(db);
        sendJson(res, 200, { settings: db.siteSettings });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/timetable') {
        sendJson(res, 200, { overrides: sanitizeTimetableOverrides(db.timetableOverrides) });
        return;
      }

      if (req.method === 'PUT' && urlPath === '/api/admin/timetable') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        const body = await bodyPromise;
        const incoming = body && typeof body === 'object' && body.overrides ? body.overrides : body;
        const validated = validateStrictTimetableOverrides(incoming);
        if (validated.error) {
          sendJson(res, 400, { error: validated.error });
          return;
        }
        db.timetableOverrides = validated.overrides;
        await writeDb(db);
        sendJson(res, 200, { overrides: db.timetableOverrides });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/student/progress') {
        const authUser = requireAuth(req, res, db, 'student');
        if (!authUser) return;
        const student = db.students.find((s) => s.phone === authUser.phone);
        if (!student) {
          sendJson(res, 404, { error: 'Student account not found.' });
          return;
        }
        sendJson(res, 200, { progress: sanitizeStudentProgress(student.progress) });
        return;
      }

      if (req.method === 'PUT' && urlPath === '/api/student/progress') {
        const authUser = requireAuth(req, res, db, 'student');
        if (!authUser) return;
        const student = db.students.find((s) => s.phone === authUser.phone);
        if (!student) {
          sendJson(res, 404, { error: 'Student account not found.' });
          return;
        }
        const body = await bodyPromise;
        const cleanProgress = sanitizeStudentProgress({
          completedIds: body.completedIds,
          recent: body.recent,
          mcqAttempts: body.mcqAttempts,
          planner: body.planner,
          masteredFlashcards: body.masteredFlashcards,
          studyDays: body.studyDays,
          missedQuestionIds: body.missedQuestionIds,
          recordingBookmarks: body.recordingBookmarks,
          updatedAt: new Date().toISOString()
        });
        student.progress = cleanProgress;
        await writeDb(db);
        sendJson(res, 200, { progress: cleanProgress });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/student/slips') {
        const authUser = requireAuth(req, res, db, 'student');
        if (!authUser) return;
        const studentMap = new Map(db.students.map((s) => [s.phone, s]));
        const slips = (Array.isArray(db.paymentSlips) ? db.paymentSlips : [])
          .filter((s) => s && s.studentPhone === authUser.phone)
          .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')))
          .map((s) => sanitizePaymentSlip(s, studentMap));
        sendJson(res, 200, { slips });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/student/slips') {
        const authUser = requireAuth(req, res, db, 'student');
        if (!authUser) return;
        const slipLimit = rateLimiter.check(`slip:${authUser.phone}`, 5, 15 * 60 * 1000);
        if (!slipLimit.allowed) {
          sendJson(res, 429, { error: 'Too many slip uploads. Please wait a few minutes and try again.' }, { 'Retry-After': String(slipLimit.retryAfterSec) });
          return;
        }
        const body = await bodyPromise;
        const month = typeof body.month === 'string' ? body.month.trim() : '';
        const amount = body.amount != null ? String(body.amount).trim().slice(0, 32) : '';
        const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';
        const validatedSlipImage = validateSlipImageDataUrl(body.slipDataUrl);

        if (!isValidMonthKey(month)) {
          sendJson(res, 400, { error: 'Select a valid payment month (YYYY-MM).' });
          return;
        }
        if (validatedSlipImage === false) {
          sendJson(res, 400, { error: 'Payment slip image must be a JPG, PNG, or WebP image under 900 KB.' });
          return;
        }
        if (!validatedSlipImage && note.length < 4) {
          sendJson(res, 400, { error: 'Upload a payment slip image or enter a bank transfer reference note.' });
          return;
        }

        if (!Array.isArray(db.paymentSlips)) {
          db.paymentSlips = [];
        }
        const existingPending = db.paymentSlips.find(
          (s) => s && s.studentPhone === authUser.phone && s.month === month && s.status === 'pending'
        );
        const nowIso = new Date().toISOString();
        let savedSlip;
        if (existingPending) {
          existingPending.amount = amount;
          existingPending.note = note;
          if (validatedSlipImage) {
            existingPending.slipDataUrl = validatedSlipImage;
          }
          existingPending.submittedAt = nowIso;
          existingPending.adminNote = '';
          savedSlip = existingPending;
        } else {
          savedSlip = {
            id: `slip-${month}-${crypto.randomUUID().slice(0, 8)}`,
            studentPhone: authUser.phone,
            studentName: authUser.name,
            batch: authUser.batch,
            month,
            amount,
            note,
            slipDataUrl: validatedSlipImage || null,
            status: 'pending',
            adminNote: '',
            submittedAt: nowIso,
            reviewedAt: null
          };
          db.paymentSlips.unshift(savedSlip);
        }
        await writeDb(db);
        const studentMap = new Map(db.students.map((s) => [s.phone, s]));
        sendJson(res, existingPending ? 200 : 201, { slip: sanitizePaymentSlip(savedSlip, studentMap) });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/admin/slips') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        const reqUrl = new URL(req.url || urlPath, 'http://localhost');
        const statusFilter = reqUrl.searchParams.get('status') || 'all';
        const studentMap = new Map(db.students.map((s) => [s.phone, s]));
        const allSlips = (Array.isArray(db.paymentSlips) ? db.paymentSlips : [])
          .filter((s) => s && (statusFilter === 'all' || s.status === statusFilter))
          .sort((a, b) => {
            if (a.status === 'pending' && b.status !== 'pending') return -1;
            if (a.status !== 'pending' && b.status === 'pending') return 1;
            return String(b.submittedAt || '').localeCompare(String(a.submittedAt || ''));
          })
          .map((s) => sanitizePaymentSlip(s, studentMap));
        sendJson(res, 200, { slips: allSlips });
        return;
      }

      if (req.method === 'POST' && urlPath.startsWith('/api/admin/slips/') && urlPath.endsWith('/review')) {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        const slipId = safeDecodePathParam(
          urlPath.slice('/api/admin/slips/'.length, -'/review'.length)
        );
        if (!slipId) {
          sendJson(res, 400, { error: 'Invalid payment slip ID.' });
          return;
        }
        const slip = (Array.isArray(db.paymentSlips) ? db.paymentSlips : []).find((s) => s && s.id === slipId);
        if (!slip) {
          sendJson(res, 404, { error: 'Payment slip not found.' });
          return;
        }
        const body = await bodyPromise;
        const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
        const adminNote = typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 240) : '';
        if (action !== 'approve' && action !== 'reject') {
          sendJson(res, 400, { error: 'Action must be "approve" or "reject".' });
          return;
        }

        slip.status = action === 'approve' ? 'approved' : 'rejected';
        slip.adminNote = adminNote;
        slip.reviewedAt = new Date().toISOString();

        let updatedStudent = null;
        const student = db.students.find((s) => s.phone === slip.studentPhone);
        if (student && action === 'approve') {
          const monthsSet = new Set(Array.isArray(student.paidMonths) ? student.paidMonths.filter(isValidMonthKey) : []);
          monthsSet.add(slip.month);
          student.paidMonths = Array.from(monthsSet).sort((a, b) => b.localeCompare(a));
          updatedStudent = sanitizeStudent(student);
        } else if (student) {
          updatedStudent = sanitizeStudent(student);
        }

        await writeDb(db);
        const studentMap = new Map(db.students.map((s) => [s.phone, s]));
        sendJson(res, 200, {
          slip: sanitizePaymentSlip(slip, studentMap),
          student: updatedStudent
        });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/recordings/session') {
        const authUser = authenticateRequest(req, db);
        if (!authUser) {
          sendJson(res, 200, { authenticated: false, user: null });
          return;
        }
        sendJson(res, 200, {
          authenticated: true,
          user: authUser.role === 'admin'
            ? { role: 'admin', name: 'Teacher Admin' }
            : {
                role: 'student',
                name: authUser.name,
                phone: authUser.phone,
                batch: authUser.batch,
                paidMonths: authUser.paidMonths
              }
        });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/recordings/logout') {
        sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookieHeader(req) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/recordings/register') {
        const regLimit = rateLimiter.check(`reg:${clientIp}`, 8, 60 * 60 * 1000);
        if (!regLimit.allowed) {
          sendJson(res, 429, { error: 'Too many registration attempts. Please try again later.' }, { 'Retry-After': String(regLimit.retryAfterSec) });
          return;
        }
        const body = await bodyPromise;
        if (typeof body.website === 'string' && body.website.trim().length > 0) {
          sendJson(res, 400, { error: 'Registration could not be completed.' });
          return;
        }
        const phone = normalizePhoneNumber(body.phone);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const batch = typeof body.batch === 'string' ? body.batch.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const staySignedIn = body.staySignedIn !== false;

        if (!phone) {
          sendJson(res, 400, { error: 'Enter a valid mobile phone number (e.g. 070 644 4353).' });
          return;
        }
        if (name.length < 2 || name.length > 80) {
          sendJson(res, 400, { error: 'Enter your full name (2 to 80 characters).' });
          return;
        }
        if (!VALID_BATCHES.has(batch)) {
          sendJson(res, 400, { error: 'Select a valid batch (2028, 2027, or 7teen).' });
          return;
        }
        if (password.length < 6 || password.length > 128) {
          sendJson(res, 400, { error: 'Password must be between 6 and 128 characters.' });
          return;
        }

        if (TEACHER_ADMIN_PHONES.has(phone)) {
          sendJson(res, 409, { error: 'This number belongs to an official ECON CAMPUS teacher account. Log in with your Teacher Admin passcode.' });
          return;
        }

        if (db.students.some((s) => s.phone === phone)) {
          sendJson(res, 409, { error: 'This phone number is already registered. Please log in instead.' });
          return;
        }

        const { salt, hash } = hashPassword(password);
        const newStudent = {
          phone,
          name,
          batch,
          passwordSalt: salt,
          passwordHash: hash,
          tokenVersion: 1,
          paidMonths: [],
          createdAt: new Date().toISOString()
        };
        db.students.push(newStudent);
        await writeDb(db);

        const token = signSessionToken({ sub: phone, role: 'student', tv: 1 }, { staySignedIn });
        sendJson(res, 201, {
          token,
          user: sanitizeStudent(newStudent)
        }, { 'Set-Cookie': buildSessionCookieHeader(token, staySignedIn, req) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/recordings/login') {
        const ipLoginLimit = rateLimiter.check(`login-ip:${clientIp}`, 25, 15 * 60 * 1000);
        if (!ipLoginLimit.allowed) {
          sendJson(res, 429, { error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' }, { 'Retry-After': String(ipLoginLimit.retryAfterSec) });
          return;
        }
        const body = await bodyPromise;
        const phone = normalizePhoneNumber(body.phone);
        const password = typeof body.password === 'string' ? body.password : '';
        const staySignedIn = body.staySignedIn !== false;

        if (!phone || !password) {
          sendJson(res, 400, { error: 'Enter both your phone number and password.' });
          return;
        }

        const acctLimit = rateLimiter.check(`login-acct:${clientIp}:${phone}`, 10, 15 * 60 * 1000);
        if (!acctLimit.allowed) {
          sendJson(res, 429, { error: 'Too many failed attempts for this account. Please wait 15 minutes.' }, { 'Retry-After': String(acctLimit.retryAfterSec) });
          return;
        }

        if (TEACHER_ADMIN_PHONES.has(phone)) {
          if (!isAdminConfigured(db)) {
            sendJson(res, 400, { error: 'Teacher Admin password is not set yet. Switch to the Teacher Admin tab to set it first.' });
            return;
          }
          if (verifyAdminPasscode(db, password)) {
            const token = signSessionToken({ sub: 'admin', role: 'admin', tv: getAdminTokenVersion(db) }, { staySignedIn });
            sendJson(res, 200, {
              token,
              user: { role: 'admin', name: 'Teacher Admin', phone }
            }, { 'Set-Cookie': buildSessionCookieHeader(token, staySignedIn, req) });
            return;
          }
          const studentMatch = db.students.find((s) => s.phone === phone);
          if (!studentMatch || !verifyPassword(password, studentMatch.passwordSalt, studentMatch.passwordHash)) {
            sendJson(res, 401, { error: 'Invalid phone number or password.' });
            return;
          }
        }

        const student = db.students.find((s) => s.phone === phone);
        if (!student) {
          verifyPassword(password, DUMMY_PASSWORD_SALT, DUMMY_PASSWORD_HASH);
          sendJson(res, 401, { error: 'Invalid phone number or password.' });
          return;
        }
        if (!verifyPassword(password, student.passwordSalt, student.passwordHash)) {
          sendJson(res, 401, { error: 'Invalid phone number or password.' });
          return;
        }

        const token = signSessionToken({ sub: student.phone, role: 'student', tv: getStudentTokenVersion(student) }, { staySignedIn });
        sendJson(res, 200, {
          token,
          user: sanitizeStudent(student)
        }, { 'Set-Cookie': buildSessionCookieHeader(token, staySignedIn, req) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/recordings/reset-password') {
        const resetLimit = rateLimiter.check(`reset:${clientIp}`, 12, 15 * 60 * 1000);
        if (!resetLimit.allowed) {
          sendJson(res, 429, { error: 'Too many reset attempts. Please wait 15 minutes and try again.' }, { 'Retry-After': String(resetLimit.retryAfterSec) });
          return;
        }
        const body = await bodyPromise;
        const phone = normalizePhoneNumber(body.phone);
        const resetCode = normalizeResetCode(body.resetCode);
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

        if (!phone) {
          sendJson(res, 400, { error: 'Enter a valid registered mobile phone number.' });
          return;
        }
        if (!resetCode) {
          sendJson(res, 400, { error: 'Enter the one-time reset code issued by your teacher or assistant.' });
          return;
        }
        if (newPassword.length < 6 || newPassword.length > 128) {
          sendJson(res, 400, { error: 'New password must be between 6 and 128 characters.' });
          return;
        }
        if (TEACHER_ADMIN_PHONES.has(phone)) {
          sendJson(res, 403, { error: 'Official teacher accounts must use Teacher Passcode Recovery on the Teacher Admin tab.' });
          return;
        }

        const student = db.students.find((s) => s.phone === phone);
        if (!student || !student.resetCodeSalt || !student.resetCodeHash || typeof student.resetCodeExpiresAt !== 'number') {
          sendJson(res, 401, { error: 'Invalid or expired reset code.' });
          return;
        }

        if (student.resetCodeExpiresAt <= Date.now()) {
          student.resetCodeSalt = null;
          student.resetCodeHash = null;
          student.resetCodeExpiresAt = null;
          student.resetAttempts = 0;
          await writeDb(db);
          sendJson(res, 401, { error: 'Invalid or expired reset code.' });
          return;
        }

        if (!verifyPassword(resetCode, student.resetCodeSalt, student.resetCodeHash)) {
          student.resetAttempts = (Number(student.resetAttempts) || 0) + 1;
          if (student.resetAttempts >= MAX_RESET_ATTEMPTS) {
            student.resetCodeSalt = null;
            student.resetCodeHash = null;
            student.resetCodeExpiresAt = null;
            student.resetAttempts = 0;
            await writeDb(db);
            sendJson(res, 401, { error: 'Too many failed attempts. That reset code has been cancelled—request a new code from WhatsApp 070 644 4353.' });
            return;
          }
          await writeDb(db);
          sendJson(res, 401, { error: 'Invalid or expired reset code.' });
          return;
        }

        const nextCreds = hashPassword(newPassword);
        student.passwordSalt = nextCreds.salt;
        student.passwordHash = nextCreds.hash;
        student.tokenVersion = getStudentTokenVersion(student) + 1;
        student.resetCodeSalt = null;
        student.resetCodeHash = null;
        student.resetCodeExpiresAt = null;
        student.resetAttempts = 0;
        student.passwordUpdatedAt = new Date().toISOString();
        await writeDb(db);

        const token = signSessionToken({ sub: student.phone, role: 'student', tv: student.tokenVersion }, { staySignedIn: true });
        sendJson(res, 200, {
          token,
          user: sanitizeStudent(student)
        }, { 'Set-Cookie': buildSessionCookieHeader(token, true, req) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/claim') {
        const claimLimit = rateLimiter.check(`admin-claim:${clientIp}`, 8, 15 * 60 * 1000);
        if (!claimLimit.allowed) {
          sendJson(res, 429, { error: 'Too many setup attempts. Please wait 15 minutes.' }, { 'Retry-After': String(claimLimit.retryAfterSec) });
          return;
        }
        if (getEnvAdminPasscode() || (db.adminAuth && db.adminAuth.hash)) {
          sendJson(res, 409, { error: 'Teacher Admin passcode is already configured.' });
          return;
        }
        const body = await bodyPromise;
        const password = typeof body.password === 'string' ? body.password : '';
        if (password.length < 6 || password.length > 128) {
          sendJson(res, 400, { error: 'Teacher Admin password must be 6 to 128 characters.' });
          return;
        }

        const { salt, hash } = hashPassword(password);
        const recoveryKey = generateRecoveryKey();
        const recoveryCreds = hashPassword(normalizeRecoveryKey(recoveryKey));
        db.adminAuth = {
          salt,
          hash,
          tokenVersion: 1,
          recoverySalt: recoveryCreds.salt,
          recoveryHash: recoveryCreds.hash,
          recoveryAttempts: 0,
          recoveryLockedUntil: null,
          claimedAt: new Date().toISOString()
        };
        await writeDb(db);

        const token = signSessionToken({ sub: 'admin', role: 'admin', tv: 1 }, { staySignedIn: true });
        sendJson(res, 201, {
          token,
          user: { role: 'admin', name: 'Teacher Admin' },
          recoveryKey
        }, { 'Set-Cookie': buildSessionCookieHeader(token, true, req) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/login') {
        const adminLoginLimit = rateLimiter.check(`admin-login:${clientIp}`, 10, 15 * 60 * 1000);
        if (!adminLoginLimit.allowed) {
          sendJson(res, 429, { error: 'Too many admin sign-in attempts. Please wait 15 minutes and try again.' }, { 'Retry-After': String(adminLoginLimit.retryAfterSec) });
          return;
        }
        if (!isAdminConfigured(db)) {
          sendJson(res, 400, { error: 'Teacher Admin password is not set yet. Use the first-run setup form to create it.' });
          return;
        }
        const body = await bodyPromise;
        const password = typeof body.password === 'string' ? body.password : '';
        const staySignedIn = body.staySignedIn !== false;
        if (!password) {
          sendJson(res, 400, { error: 'Enter the Teacher Admin passcode.' });
          return;
        }

        if (!verifyAdminPasscode(db, password)) {
          sendJson(res, 401, { error: 'Invalid Teacher Admin passcode.' });
          return;
        }

        const token = signSessionToken({ sub: 'admin', role: 'admin', tv: getAdminTokenVersion(db) }, { staySignedIn });
        sendJson(res, 200, {
          token,
          user: { role: 'admin', name: 'Teacher Admin' }
        }, { 'Set-Cookie': buildSessionCookieHeader(token, staySignedIn, req) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/reset-passcode') {
        const adminResetLimit = rateLimiter.check(`admin-reset:${clientIp}`, 8, 15 * 60 * 1000);
        if (!adminResetLimit.allowed) {
          sendJson(res, 429, { error: 'Too many recovery attempts. Please wait 15 minutes.' }, { 'Retry-After': String(adminResetLimit.retryAfterSec) });
          return;
        }
        if (getEnvAdminPasscode()) {
          sendJson(res, 409, {
            error: 'ECON_ADMIN_PASSCODE is active in your server environment. Update or remove ECON_ADMIN_PASSCODE in AI Studio Settings → Secrets or Vercel Environment Variables.'
          });
          return;
        }

        const body = await bodyPromise;
        const recoveryKeyRaw = typeof body.recoveryKey === 'string' ? body.recoveryKey : '';
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
        if (!recoveryKeyRaw.trim()) {
          sendJson(res, 400, { error: 'Enter your Teacher Recovery Key.' });
          return;
        }
        if (newPassword.length < 6 || newPassword.length > 128) {
          sendJson(res, 400, { error: 'New Teacher Admin passcode must be 6 to 128 characters.' });
          return;
        }

        const envRecoveryKey = getEnvAdminRecoveryKey();
        const hasStoredRecovery = Boolean(db.adminAuth && db.adminAuth.recoverySalt && db.adminAuth.recoveryHash);
        if (!envRecoveryKey && !hasStoredRecovery) {
          sendJson(res, 409, {
            error: 'No stored Teacher Recovery Key exists for this account. Set ECON_ADMIN_PASSCODE or ECON_ADMIN_RECOVERY_KEY in your environment variables to regain access.'
          });
          return;
        }

        if (db.adminAuth && typeof db.adminAuth.recoveryLockedUntil === 'number' && db.adminAuth.recoveryLockedUntil > Date.now()) {
          sendJson(res, 429, { error: 'Too many failed recovery attempts. Please wait 15 minutes before trying again.' });
          return;
        }

        let matched = false;
        if (envRecoveryKey && constantTimeStringDigestEqual(recoveryKeyRaw.trim(), envRecoveryKey)) {
          matched = true;
        } else if (hasStoredRecovery) {
          const normalizedKey = normalizeRecoveryKey(recoveryKeyRaw);
          if (normalizedKey && verifyPassword(normalizedKey, db.adminAuth.recoverySalt, db.adminAuth.recoveryHash)) {
            matched = true;
          }
        }

        if (!matched) {
          if (db.adminAuth) {
            db.adminAuth.recoveryAttempts = (Number(db.adminAuth.recoveryAttempts) || 0) + 1;
            if (db.adminAuth.recoveryAttempts >= MAX_RESET_ATTEMPTS) {
              db.adminAuth.recoveryLockedUntil = Date.now() + RECOVERY_LOCKOUT_MS;
              db.adminAuth.recoveryAttempts = 0;
              await writeDb(db);
              sendJson(res, 429, { error: 'Too many failed recovery attempts. Teacher recovery is locked for 15 minutes.' });
              return;
            }
            await writeDb(db);
          }
          sendJson(res, 401, { error: 'Invalid Teacher Recovery Key.' });
          return;
        }

        const nextPass = hashPassword(newPassword);
        const nextRecoveryKey = generateRecoveryKey();
        const nextRecovery = hashPassword(normalizeRecoveryKey(nextRecoveryKey));
        const nextAdminTv = (Number(db.adminAuth && db.adminAuth.tokenVersion) || 1) + 1;
        db.adminAuth = {
          salt: nextPass.salt,
          hash: nextPass.hash,
          tokenVersion: nextAdminTv,
          recoverySalt: nextRecovery.salt,
          recoveryHash: nextRecovery.hash,
          recoveryAttempts: 0,
          recoveryLockedUntil: null,
          claimedAt: (db.adminAuth && db.adminAuth.claimedAt) || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        await writeDb(db);

        const token = signSessionToken({ sub: 'admin', role: 'admin', tv: nextAdminTv }, { staySignedIn: true });
        sendJson(res, 200, {
          token,
          user: { role: 'admin', name: 'Teacher Admin' },
          recoveryKey: nextRecoveryKey
        }, { 'Set-Cookie': buildSessionCookieHeader(token, true, req) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/change-passcode') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        if (getEnvAdminPasscode()) {
          sendJson(res, 409, {
            error: 'ECON_ADMIN_PASSCODE is active in your server environment. Change it in AI Studio Settings → Secrets or Vercel Environment Variables.'
          });
          return;
        }

        const body = await bodyPromise;
        const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
        if (!currentPassword) {
          sendJson(res, 400, { error: 'Enter your current Teacher Admin passcode.' });
          return;
        }
        if (newPassword.length < 6 || newPassword.length > 128) {
          sendJson(res, 400, { error: 'New Teacher Admin passcode must be 6 to 128 characters.' });
          return;
        }
        if (!verifyAdminPasscode(db, currentPassword)) {
          sendJson(res, 401, { error: 'Current Teacher Admin passcode is incorrect.' });
          return;
        }

        const nextPass = hashPassword(newPassword);
        let generatedRecoveryKey = null;
        let recoverySalt = db.adminAuth && db.adminAuth.recoverySalt ? db.adminAuth.recoverySalt : null;
        let recoveryHash = db.adminAuth && db.adminAuth.recoveryHash ? db.adminAuth.recoveryHash : null;
        if (!recoverySalt || !recoveryHash) {
          generatedRecoveryKey = generateRecoveryKey();
          const recoveryCreds = hashPassword(normalizeRecoveryKey(generatedRecoveryKey));
          recoverySalt = recoveryCreds.salt;
          recoveryHash = recoveryCreds.hash;
        }

        const nextAdminTv = (Number(db.adminAuth && db.adminAuth.tokenVersion) || 1) + 1;
        db.adminAuth = {
          salt: nextPass.salt,
          hash: nextPass.hash,
          tokenVersion: nextAdminTv,
          recoverySalt,
          recoveryHash,
          recoveryAttempts: 0,
          recoveryLockedUntil: null,
          claimedAt: (db.adminAuth && db.adminAuth.claimedAt) || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        await writeDb(db);

        const freshToken = signSessionToken({ sub: 'admin', role: 'admin', tv: nextAdminTv }, { staySignedIn: true });
        sendJson(res, 200, {
          updated: true,
          token: freshToken,
          ...(generatedRecoveryKey ? { recoveryKey: generatedRecoveryKey } : {})
        }, { 'Set-Cookie': buildSessionCookieHeader(freshToken, true, req) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/recovery-key') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        if (getEnvAdminPasscode()) {
          sendJson(res, 409, {
            error: 'ECON_ADMIN_PASSCODE is active in your server environment. Recovery keys apply only when using a database-stored passcode.'
          });
          return;
        }
        if (!db.adminAuth || !db.adminAuth.hash) {
          sendJson(res, 400, { error: 'Teacher Admin passcode is not configured in storage.' });
          return;
        }

        const recoveryKey = generateRecoveryKey();
        const recoveryCreds = hashPassword(normalizeRecoveryKey(recoveryKey));
        db.adminAuth.recoverySalt = recoveryCreds.salt;
        db.adminAuth.recoveryHash = recoveryCreds.hash;
        db.adminAuth.recoveryAttempts = 0;
        db.adminAuth.recoveryLockedUntil = null;
        db.adminAuth.updatedAt = new Date().toISOString();
        await writeDb(db);

        sendJson(res, 200, { recoveryKey });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/recordings') {
        const authUser = requireAuth(req, res, db);
        if (!authUser) return;
        sendJson(res, 200, buildRecordingsResponse(db, authUser));
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/admin/backup') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        await runDailyBackup(db, { force: true });
        const dateStamp = getUtcDateStamp();
        const fileName = `econ-campus-backup-${dateStamp}.json`;
        const safeBackup = {
          backupCreatedAt: new Date().toISOString(),
          backupDate: dateStamp,
          students: db.students.map(sanitizeStudent),
          recordings: db.recordings,
          adSettings: sanitizeAdSettings(db.adSettings),
          libraryOverrides: sanitizeLibraryOverrides(db.libraryOverrides),
          siteSettings: sanitizeSiteSettings(db.siteSettings),
          timetableOverrides: sanitizeTimetableOverrides(db.timetableOverrides),
          paymentSlipsCount: Array.isArray(db.paymentSlips) ? db.paymentSlips.length : 0
        };
        const payload = Buffer.from(JSON.stringify(safeBackup, null, 2), 'utf8');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${fileName}"`,
          'Content-Length': String(payload.length),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'strict-origin-when-cross-origin'
        });
        res.end(payload);
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/admin/students/export') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;
        const sheets = buildStudentsWorkbookSheets(db.students.map(sanitizeStudent));
        const xlsxBuffer = buildXlsxBuffer(sheets);
        const dateStamp = new Date().toISOString().slice(0, 10);
        const fileName = `econ-campus-students-${dateStamp}.xlsx`;
        res.writeHead(200, {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${fileName}"`,
          'Content-Length': String(xlsxBuffer.length),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'strict-origin-when-cross-origin'
        });
        res.end(xlsxBuffer);
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/students') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;

        const body = await bodyPromise;
        const phone = normalizePhoneNumber(body.phone);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const batch = typeof body.batch === 'string' ? body.batch.trim() : '2027';
        const password = typeof body.password === 'string' ? body.password : '';
        const paidMonths = Array.isArray(body.paidMonths)
          ? Array.from(new Set(body.paidMonths.filter((m) => typeof m === 'string' && isValidMonthKey(m)))).sort((a, b) => b.localeCompare(a))
          : [];

        if (!phone) {
          sendJson(res, 400, { error: 'Enter a valid student phone number.' });
          return;
        }
        if (TEACHER_ADMIN_PHONES.has(phone)) {
          sendJson(res, 409, { error: 'Official teacher numbers cannot be assigned as student accounts.' });
          return;
        }
        if (!VALID_BATCHES.has(batch)) {
          sendJson(res, 400, { error: 'Select a valid batch (2028, 2027, or 7teen).' });
          return;
        }

        const existingIdx = db.students.findIndex((s) => s.phone === phone);
        if (existingIdx !== -1) {
          const existing = db.students[existingIdx];
          if (name.length >= 2 && name.length <= 80) {
            existing.name = name;
          }
          existing.batch = batch;
          existing.paidMonths = paidMonths;
          if (password.length > 0) {
            if (password.length < 6 || password.length > 128) {
              sendJson(res, 400, { error: 'New password must be 6 to 128 characters.' });
              return;
            }
            const nextCreds = hashPassword(password);
            existing.passwordSalt = nextCreds.salt;
            existing.passwordHash = nextCreds.hash;
            existing.tokenVersion = getStudentTokenVersion(existing) + 1;
            existing.resetCodeSalt = null;
            existing.resetCodeHash = null;
            existing.resetCodeExpiresAt = null;
            existing.resetAttempts = 0;
          }
          await writeDb(db);
          sendJson(res, 200, { student: sanitizeStudent(existing) });
          return;
        }

        if (name.length < 2 || name.length > 80) {
          sendJson(res, 400, { error: 'Enter student full name (2 to 80 characters).' });
          return;
        }
        if (password.length < 6 || password.length > 128) {
          sendJson(res, 400, { error: 'Initial student password must be 6 to 128 characters.' });
          return;
        }

        const creds = hashPassword(password);
        const created = {
          phone,
          name,
          batch,
          passwordSalt: creds.salt,
          passwordHash: creds.hash,
          paidMonths,
          createdAt: new Date().toISOString()
        };
        db.students.push(created);
        await writeDb(db);
        sendJson(res, 201, { student: sanitizeStudent(created) });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/students/bulk') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;

        const body = await bodyPromise;
        const action = typeof body.action === 'string' ? body.action.trim() : '';
        const month = typeof body.month === 'string' ? body.month.trim() : '';
        const rawPhones = Array.isArray(body.phones) ? body.phones : [];

        if (action !== 'unlock_month' && action !== 'remove_month') {
          sendJson(res, 400, { error: 'Select a valid bulk action (unlock_month or remove_month).' });
          return;
        }
        if (!isValidMonthKey(month)) {
          sendJson(res, 400, { error: 'Select a valid month (YYYY-MM).' });
          return;
        }
        if (rawPhones.length === 0 || rawPhones.length > 500) {
          sendJson(res, 400, { error: 'Select between 1 and 500 students for a bulk update.' });
          return;
        }

        const phoneSet = new Set();
        rawPhones.forEach((p) => {
          const norm = normalizePhoneNumber(typeof p === 'string' ? p : '');
          if (norm && !TEACHER_ADMIN_PHONES.has(norm)) {
            phoneSet.add(norm);
          }
        });

        let updatedCount = 0;
        db.students.forEach((stu) => {
          if (!stu || !phoneSet.has(stu.phone)) return;
          const current = Array.isArray(stu.paidMonths) ? stu.paidMonths : [];
          if (action === 'unlock_month') {
            if (!current.includes(month)) {
              stu.paidMonths = Array.from(new Set([...current, month])).sort((a, b) => b.localeCompare(a));
              updatedCount += 1;
            }
          } else {
            if (current.includes(month)) {
              stu.paidMonths = current.filter((m) => m !== month);
              updatedCount += 1;
            }
          }
        });

        if (updatedCount > 0) {
          await writeDb(db);
        }

        sendJson(res, 200, {
          updatedCount,
          selectedCount: phoneSet.size,
          month,
          action,
          students: db.students.map(sanitizeStudent)
        });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/students/reset-code') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;

        const body = await bodyPromise;
        const phone = normalizePhoneNumber(body.phone);
        if (!phone) {
          sendJson(res, 400, { error: 'Enter a valid student phone number.' });
          return;
        }
        if (TEACHER_ADMIN_PHONES.has(phone)) {
          sendJson(res, 409, { error: 'Official teacher numbers cannot use student reset codes.' });
          return;
        }

        const student = db.students.find((s) => s.phone === phone);
        if (!student) {
          sendJson(res, 404, { error: 'Student account not found for that phone number.' });
          return;
        }

        const resetCode = generateResetCode();
        const resetCreds = hashPassword(normalizeResetCode(resetCode));
        student.resetCodeSalt = resetCreds.salt;
        student.resetCodeHash = resetCreds.hash;
        student.resetCodeExpiresAt = Date.now() + RESET_CODE_TTL_MS;
        student.resetAttempts = 0;
        await writeDb(db);

        sendJson(res, 200, {
          phone: student.phone,
          name: student.name,
          resetCode,
          expiresInMinutes: 15,
          expiresAt: new Date(student.resetCodeExpiresAt).toISOString()
        });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/admin/recordings') {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;

        const body = await bodyPromise;
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        const batch = typeof body.batch === 'string' ? body.batch.trim() : '';
        const month = typeof body.month === 'string' ? body.month.trim() : '';
        const recordedDate = typeof body.recordedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.recordedDate.trim())
          ? body.recordedDate.trim()
          : `${month}-01`;
        const duration = typeof body.duration === 'string' && body.duration.trim()
          ? body.duration.trim().slice(0, 30)
          : '1h 30m';
        const description = typeof body.description === 'string'
          ? body.description.trim().slice(0, 400)
          : '';
        const isFreePreview = Boolean(body.isFreePreview);
        const videoUrl = sanitizeHttpsUrl(body.videoUrl);

        if (title.length < 3 || title.length > 160) {
          sendJson(res, 400, { error: 'Recording title must be 3 to 160 characters.' });
          return;
        }
        if (!VALID_RECORDING_BATCHES.has(batch)) {
          sendJson(res, 400, { error: 'Select a valid batch (all, 2028, 2027, or 7teen).' });
          return;
        }
        if (!isValidMonthKey(month)) {
          sendJson(res, 400, { error: 'Select a valid recording month (YYYY-MM).' });
          return;
        }
        if (videoUrl === false) {
          sendJson(res, 400, { error: 'Video URL must be a valid https:// link (YouTube, Google Drive, Vimeo, or MP4).' });
          return;
        }

        const newRec = {
          id: `rec-${month}-${crypto.randomUUID().slice(0, 8)}`,
          title,
          batch,
          month,
          recordedDate,
          duration,
          relatedLessonId: null,
          isFreePreview,
          description,
          videoUrl
        };
        db.recordings.unshift(newRec);
        await writeDb(db);
        sendJson(res, 201, { recording: newRec });
        return;
      }

      if (req.method === 'DELETE' && urlPath.startsWith('/api/admin/recordings/')) {
        const authUser = requireAuth(req, res, db, 'admin');
        if (!authUser) return;

        const id = safeDecodePathParam(urlPath.slice('/api/admin/recordings/'.length));
        if (!id) {
          sendJson(res, 400, { error: 'Invalid recording ID.' });
          return;
        }
        const idx = db.recordings.findIndex((r) => r.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Recording not found.' });
          return;
        }
        db.recordings.splice(idx, 1);
        await writeDb(db);
        sendJson(res, 200, { deletedId: id });
        return;
      }

      sendJson(res, 404, { error: 'API route not found.' });
    } catch (err) {
      const status = err && typeof err.statusCode === 'number' ? err.statusCode : 500;
      if (status === 500 && process.env.NODE_ENV !== 'production') {
        console.error('[recordings-api] error code:', err && err.code ? err.code : 'UNKNOWN');
      }
      sendJson(res, status, { error: status === 500 ? 'Something went wrong. Please try again.' : err.message });
    }
  }

  handleApiRequest.runDailyBackup = () => runDailyBackup();
  return handleApiRequest;
}

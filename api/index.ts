import express, { type Express, type Request, type Response } from 'express';
import fs from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

let currentDir = process.cwd();
try {
  if (typeof import.meta !== 'undefined' && import.meta.url) {
    currentDir = path.dirname(fileURLToPath(import.meta.url));
  }
} catch {
  currentDir = process.cwd();
}

const DEFAULT_UPSTREAM_BASE =
  'https://preview-chat-280cc264-6b22-48d2-a60e-2e3fbf972486.space-z.ai';

function resolveUpstreamBase(): string {
  const raw = (process.env.UPSTREAM_API_BASE || DEFAULT_UPSTREAM_BASE).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    }
  } catch {
    // fall through to default
  }
  return DEFAULT_UPSTREAM_BASE;
}

const UPSTREAM_BASE = resolveUpstreamBase();

// Read-only bundled seed cache locations (included in Vercel via vercel.json includeFiles)
const SEED_CACHE_DIRS = [
  path.resolve(process.cwd(), '.hiru-cache'),
  path.resolve(currentDir, '..', '.hiru-cache'),
  path.resolve(currentDir, '.hiru-cache'),
];

// Writable runtime cache directory: Vercel serverless filesystem is read-only outside /tmp
const RUNTIME_CACHE_DIR =
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? path.join(os.tmpdir(), 'hiru-cache')
    : path.resolve(process.cwd(), '.hiru-cache');

function ensureDir(dir: string): boolean {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

interface CacheEntry {
  data: unknown;
  ts: number;
  ttl: number;
}

const memCache = new Map<string, CacheEntry>();

function safeCacheKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 140);
}

function resolveContainedFile(baseDir: string, filename: string): string | null {
  const resolvedBase = path.resolve(baseDir);
  const resolvedFile = path.resolve(resolvedBase, filename);
  if (!resolvedFile.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedFile;
}

function readDiskCache(key: string): unknown | null {
  const filename = `${safeCacheKey(key)}.json`;
  const dirs = [RUNTIME_CACHE_DIR, ...SEED_CACHE_DIRS];
  for (const dir of dirs) {
    try {
      const file = resolveContainedFile(dir, filename);
      if (file && fs.existsSync(file)) {
        const raw = fs.readFileSync(file, 'utf8');
        return JSON.parse(raw);
      }
    } catch {
      // ignore corrupt or unreadable cache files
    }
  }
  return null;
}

function writeDiskCache(key: string, data: unknown): void {
  try {
    if (!ensureDir(RUNTIME_CACHE_DIR)) return;
    const file = resolveContainedFile(RUNTIME_CACHE_DIR, `${safeCacheKey(key)}.json`);
    if (!file) return;
    fs.writeFileSync(file, JSON.stringify(data), 'utf8');
  } catch {
    // ignore disk write errors on read-only or ephemeral filesystems
  }
}

function sanitizeBranding(val: unknown): unknown {
  if (typeof val === 'string') {
    return val
      .replace(/Study\s*Bison/gi, 'HIRU STYDY')
      .replace(/Study\s*Monkey/gi, 'HIRU STYDY')
      .replace(/\bSB-/g, 'HS-');
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeBranding);
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      // Do not rewrite media/document URLs
      if (
        k === 'thumbnail' ||
        k === 'fileUrl' ||
        k === 'url' ||
        k === 'authorAvatar' ||
        k === 'pdfUrl'
      ) {
        out[k] = v;
      } else {
        out[k] = sanitizeBranding(v);
      }
    }
    return out;
  }
  return val;
}

async function fetchUpstreamJson(
  upstreamPath: string,
  options: {
    cacheKey?: string;
    ttlMs?: number;
    forceRefresh?: boolean;
    timeoutMs?: number;
    method?: string;
    body?: string;
  } = {}
): Promise<{ status: number; data: unknown; cached?: boolean }> {
  const {
    cacheKey,
    ttlMs = 5 * 60 * 1000,
    forceRefresh = false,
    timeoutMs = 20000,
    method = 'GET',
    body,
  } = options;

  if (cacheKey && !forceRefresh && method === 'GET') {
    const hit = memCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < hit.ttl) {
      return { status: 200, data: hit.data, cached: true };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${UPSTREAM_BASE}${upstreamPath}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        'User-Agent': 'HIRU-STYDY-Server/1.0',
      },
      body,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Upstream non-JSON (${res.status})`);
    }

    const cleaned = sanitizeBranding(parsed);

    if (res.ok && cacheKey && method === 'GET') {
      memCache.set(cacheKey, { data: cleaned, ts: Date.now(), ttl: ttlMs });
      writeDiskCache(cacheKey, cleaned);
    }

    return { status: res.status, data: cleaned };
  } catch (err) {
    clearTimeout(timer);
    if (cacheKey && method === 'GET') {
      const staleMem = memCache.get(cacheKey);
      if (staleMem) {
        return { status: 200, data: staleMem.data, cached: true };
      }
      const disk = readDiskCache(cacheKey);
      if (disk) {
        memCache.set(cacheKey, { data: disk, ts: Date.now(), ttl: ttlMs });
        return { status: 200, data: disk, cached: true };
      }
    }
    throw err;
  }
}

// Local user comments store (persisted alongside upstream database comments)
interface LocalComment {
  id: number;
  contentId: number;
  courseId: number;
  authorName: string;
  authorAvatar: string;
  isBot: boolean;
  body: string;
  parentId: number;
  likes: number;
  createdAt: string;
}

let inMemoryComments: LocalComment[] | null = null;

function loadLocalComments(): LocalComment[] {
  if (inMemoryComments) {
    return inMemoryComments;
  }
  const file = resolveContainedFile(RUNTIME_CACHE_DIR, 'local_comments.json');
  try {
    if (file && fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(parsed)) {
        inMemoryComments = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore unreadable comments file
  }
  inMemoryComments = [];
  return inMemoryComments;
}

function saveLocalComments(comments: LocalComment[]): void {
  inMemoryComments = comments;
  try {
    if (!ensureDir(RUNTIME_CACHE_DIR)) return;
    const file = resolveContainedFile(RUNTIME_CACHE_DIR, 'local_comments.json');
    if (!file) return;
    fs.writeFileSync(file, JSON.stringify(comments, null, 2), 'utf8');
  } catch {
    // ignore disk write errors on read-only/ephemeral filesystems
  }
}

const ALLOWED_MEDIA_HOSTS = [
  'dylnd2lqy6eys.cloudfront.net',
  'dbil3go8szhu6.cloudfront.net',
  'dxixtlyravvxx.cloudfront.net',
  'cloudfront.net',
  'nexttoppers.com',
];

function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    // Explicitly block loopback and IP literals
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.includes(':')
    ) {
      return false;
    }
    return ALLOWED_MEDIA_HOSTS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

function isSafeProxyContentType(ct: string): boolean {
  const lower = ct.toLowerCase().split(';')[0].trim();
  return (
    lower === 'application/pdf' ||
    lower === 'application/octet-stream' ||
    lower.startsWith('image/')
  );
}

function createApiRouter() {
  const router = express.Router();

  // 0. Root API status
  router.get('/', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'HIRU STYDY API', ts: Date.now() });
  });

  // 1. Batches catalog
  router.get('/batches', async (req: Request, res: Response) => {
    try {
      const force = req.query.refresh === '1';
      const result = await fetchUpstreamJson('/api/batches', {
        cacheKey: 'batches_all',
        ttlMs: 10 * 60 * 1000,
        forceRefresh: force,
      });
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({
        new: [],
        old: [],
        error: 'Unable to reach batch catalog. Please try again.',
      });
    }
  });

  // 2. Batch overview
  router.get('/overview', async (req: Request, res: Response) => {
    const courseId = Number(req.query.courseId);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      return res.status(400).json({ success: false, error: 'Invalid courseId' });
    }
    try {
      const result = await fetchUpstreamJson(`/api/overview?courseId=${courseId}`, {
        cacheKey: `overview_${courseId}`,
        ttlMs: 15 * 60 * 1000,
      });
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({ success: false, error: 'Failed to load batch overview.' });
    }
  });

  // 3. Batch content (folders & files)
  router.get('/content', async (req: Request, res: Response) => {
    const courseId = Number(req.query.courseId);
    const folderId = Number(req.query.folderId ?? 0);
    const force = req.query.refresh === '1';
    if (
      !Number.isInteger(courseId) ||
      courseId <= 0 ||
      !Number.isInteger(folderId) ||
      folderId < 0
    ) {
      return res.status(400).json({ success: false, error: 'Invalid parameters' });
    }
    try {
      const qs = `/api/content?courseId=${courseId}&folderId=${folderId}${force ? '&refresh=1' : ''}`;
      const result = await fetchUpstreamJson(qs, {
        cacheKey: `content_${courseId}_${folderId}`,
        ttlMs: 10 * 60 * 1000,
        forceRefresh: force,
      });
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({ success: false, data: [], error: 'Failed to load folder contents.' });
    }
  });

  // 4. Batch tree
  router.get('/batch-tree', async (req: Request, res: Response) => {
    const courseId = Number(req.query.courseId);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      return res.status(400).json({ success: false, error: 'Invalid courseId' });
    }
    try {
      const result = await fetchUpstreamJson(`/api/batch-tree?courseId=${courseId}`, {
        cacheKey: `tree_${courseId}`,
        ttlMs: 15 * 60 * 1000,
      });
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({ success: false, error: 'Failed to load batch tree.' });
    }
  });

  // 5. Live & upcoming classes
  router.get('/live', async (req: Request, res: Response) => {
    const courseId = Number(req.query.courseId);
    const type = String(req.query.type ?? '1');
    if (!Number.isInteger(courseId) || courseId <= 0 || !/^[0-9]+$/.test(type)) {
      return res.status(400).json({ success: false, error: 'Invalid parameters' });
    }
    try {
      const result = await fetchUpstreamJson(`/api/live?courseId=${courseId}&type=${type}`, {
        cacheKey: `live_${courseId}_${type}`,
        ttlMs: 2 * 60 * 1000,
      });
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({ success: false, data: [], error: 'Failed to load live schedule.' });
    }
  });

  // 6. Media resolver (HLS streams, PDFs, related notes)
  router.get('/resolve', async (req: Request, res: Response) => {
    const courseId = Number(req.query.courseId);
    const contentId = Number(req.query.contentId);
    const extras = req.query.extras === '1' ? '&extras=1' : '';
    if (
      !Number.isInteger(courseId) ||
      courseId <= 0 ||
      !Number.isInteger(contentId) ||
      contentId <= 0
    ) {
      return res.status(400).json({ ok: false, reason: 'Invalid courseId or contentId' });
    }
    try {
      const result = await fetchUpstreamJson(
        `/api/resolve?courseId=${courseId}&contentId=${contentId}${extras}`,
        {
          cacheKey: `resolve_${courseId}_${contentId}_${extras ? '1' : '0'}`,
          ttlMs: 5 * 60 * 1000,
          timeoutMs: 25000,
        }
      );
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({
        ok: false,
        reason: 'Stream resolver is temporarily busy. Please click Retry.',
      });
    }
  });

  // 7. Comments (GET merges upstream + local user comments; POST adds local comment)
  router.get('/comments', async (req: Request, res: Response) => {
    const courseId = Number(req.query.courseId);
    const contentId = Number(req.query.contentId);
    if (
      !Number.isInteger(courseId) ||
      courseId <= 0 ||
      !Number.isInteger(contentId) ||
      contentId <= 0
    ) {
      return res.status(400).json({ success: false, data: [] });
    }
    const local = loadLocalComments().filter(
      (c) => c.courseId === courseId && c.contentId === contentId
    );
    try {
      const result = await fetchUpstreamJson(
        `/api/comments?contentId=${contentId}&courseId=${courseId}`,
        {
          cacheKey: `comments_${courseId}_${contentId}`,
          ttlMs: 3 * 60 * 1000,
        }
      );
      const upstreamObj = result.data as { success?: boolean; data?: LocalComment[] };
      const upstreamList = Array.isArray(upstreamObj?.data) ? upstreamObj.data : [];
      res.json({
        success: true,
        data: [...local, ...upstreamList],
      });
    } catch {
      res.json({ success: true, data: local });
    }
  });

  router.post('/comments', (req: Request, res: Response) => {
    const { courseId, contentId, authorName, body, parentId } = req.body ?? {};
    const cId = Number(courseId);
    const ctId = Number(contentId);
    const cleanBody = String(body ?? '').trim().slice(0, 1000);
    const cleanName = String(authorName ?? 'Student').trim().slice(0, 60) || 'Student';
    if (!Number.isInteger(cId) || cId <= 0 || !Number.isInteger(ctId) || ctId <= 0 || !cleanBody) {
      return res.status(400).json({ success: false, error: 'Comment text is required.' });
    }
    const all = loadLocalComments();
    const newComment: LocalComment = {
      id: Date.now(),
      courseId: cId,
      contentId: ctId,
      authorName: cleanName,
      authorAvatar: '',
      isBot: false,
      body: cleanBody,
      parentId: Number.isInteger(Number(parentId)) ? Number(parentId) : 0,
      likes: 0,
      createdAt: new Date().toISOString(),
    };
    all.unshift(newComment);
    saveLocalComments(all);
    res.status(201).json({ success: true, data: newComment });
  });

  // 8. Mock tests & grading
  router.get('/test', async (req: Request, res: Response) => {
    const courseId = Number(req.query.courseId);
    const contentId = Number(req.query.contentId);
    if (
      !Number.isInteger(courseId) ||
      courseId <= 0 ||
      !Number.isInteger(contentId) ||
      contentId <= 0
    ) {
      return res.status(400).json({ ok: false, reason: 'Invalid test parameters' });
    }
    try {
      const result = await fetchUpstreamJson(
        `/api/test?courseId=${courseId}&contentId=${contentId}`,
        {
          cacheKey: `test_${courseId}_${contentId}`,
          ttlMs: 10 * 60 * 1000,
          timeoutMs: 25000,
        }
      );
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({
        ok: false,
        reason: 'Mock test paper is currently unavailable from the upstream server.',
      });
    }
  });

  router.post('/test/grade', async (req: Request, res: Response) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ ok: false, reason: 'Invalid grade submission payload.' });
    }
    try {
      const result = await fetchUpstreamJson('/api/test/grade', {
        method: 'POST',
        body: JSON.stringify(req.body),
        timeoutMs: 25000,
      });
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({ ok: false, reason: 'Unable to submit test grade right now.' });
    }
  });

  // 9. Stream access key status & catalog counts
  router.get('/key-status', async (req: Request, res: Response) => {
    const rotate = req.query.rotate === '1';
    try {
      const result = await fetchUpstreamJson(`/api/key-status${rotate ? '?rotate=1' : ''}`, {
        cacheKey: rotate ? undefined : 'key_status',
        ttlMs: 60 * 1000,
        forceRefresh: rotate,
      });
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({
        key: { hasKey: false, masked: 'HS-****-****', expiresAt: null, expired: true },
        catalog: {
          batches: 70,
          folders: 10476,
          items: 40532,
          videos: 17719,
          pdfs: 21370,
          tests: 1443,
        },
      });
    }
  });

  // 10. Ping health check
  router.get('/ping', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'HIRU STYDY', ts: Date.now() });
  });

  // 11. Safe PDF / Media download proxy (prevents CORS issues on inline PDF preview & downloads)
  router.get('/pdf-proxy', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url ?? '');
    const download = req.query.download === '1';
    const filename =
      String(req.query.name ?? 'hiru-stydy-notes.pdf')
        .replace(/[^a-zA-Z0-9._ -]/g, '')
        .trim()
        .slice(0, 120) || 'hiru-stydy-notes.pdf';

    if (!rawUrl || !isAllowedMediaUrl(rawUrl)) {
      return res.status(400).json({ error: 'Disallowed or invalid media URL' });
    }

    try {
      const upstream = await fetch(rawUrl, {
        headers: { 'User-Agent': 'HIRU-STYDY-Server/1.0' },
        redirect: 'manual',
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        return res.status(400).json({ error: 'Redirected media URLs are not permitted' });
      }
      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: 'Upstream file fetch failed' });
      }
      const rawContentType = upstream.headers.get('content-type') || 'application/pdf';
      const contentType = isSafeProxyContentType(rawContentType)
        ? rawContentType
        : 'application/pdf';
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `${download ? 'attachment' : 'inline'}; filename="${filename.endsWith('.pdf') ? filename : `${filename}.pdf`}"`
      );
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(502).json({ error: 'Failed to proxy document' });
    }
  });

  return router;
}

export function registerApiRoutes(app: Express): void {
  const apiRouter = createApiRouter();
  app.use('/api', apiRouter);
}

// Standalone Express app for Vercel Serverless Functions (/api/index.ts)
const vercelApp = express();
vercelApp.use(express.json({ limit: '2mb' }));

const vercelApiRouter = createApiRouter();
vercelApp.use('/api', vercelApiRouter);
vercelApp.use('/', vercelApiRouter);

vercelApp.use((req: Request, res: Response) => {
  res.status(404).json({ ok: false, error: 'API route not found', path: req.url });
});

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      if (parsed.searchParams.has('__path')) {
        const pathParts = parsed.searchParams.getAll('__path').filter(Boolean);
        parsed.searchParams.delete('__path');
        const rawPath = pathParts.join('/').replace(/^\/+/, '');
        const cleanPath = rawPath === 'index' ? '' : rawPath;
        const qs = parsed.searchParams.toString();
        req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
      } else if (parsed.pathname === '/api/index' || parsed.pathname === '/api/index/') {
        const qs = parsed.searchParams.toString();
        req.url = `/api/${qs ? `?${qs}` : ''}`;
      }
    } catch {
      // keep original req.url if URL parsing fails
    }
  }
  return vercelApp(req as unknown as Request, res as unknown as Response);
}

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPSTREAM_BASE =
  process.env.UPSTREAM_API_BASE ||
  'https://preview-chat-280cc264-6b22-48d2-a60e-2e3fbf972486.space-z.ai';

const CACHE_DIR = path.resolve(__dirname, '.hiru-cache');
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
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

function readDiskCache(key: string): unknown | null {
  try {
    const file = path.join(CACHE_DIR, `${safeCacheKey(key)}.json`);
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf8');
      return JSON.parse(raw);
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function writeDiskCache(key: string, data: unknown): void {
  try {
    const file = path.join(CACHE_DIR, `${safeCacheKey(key)}.json`);
    fs.writeFileSync(file, JSON.stringify(data), 'utf8');
  } catch {
    // ignore disk write errors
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
      // Do not rewrite URLs
      if (k === 'thumbnail' || k === 'fileUrl' || k === 'url' || k === 'authorAvatar' || k === 'pdfUrl') {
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

const COMMENTS_FILE = path.join(CACHE_DIR, 'local_comments.json');

function loadLocalComments(): LocalComment[] {
  try {
    if (fs.existsSync(COMMENTS_FILE)) {
      return JSON.parse(fs.readFileSync(COMMENTS_FILE, 'utf8'));
    }
  } catch {
    // ignore
  }
  return [];
}

function saveLocalComments(comments: LocalComment[]): void {
  try {
    fs.writeFileSync(COMMENTS_FILE, JSON.stringify(comments, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

const ALLOWED_MEDIA_HOSTS = [
  'dylnd2lqy6eys.cloudfront.net',
  'dbil3go8szhu6.cloudfront.net',
  'cloudfront.net',
  'nexttoppers.com',
];

function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return ALLOWED_MEDIA_HOSTS.some(
      (host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)
    );
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // 1. Batches catalog
  app.get('/api/batches', async (req, res) => {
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
  app.get('/api/overview', async (req, res) => {
    const courseId = Number(req.query.courseId);
    if (!Number.isFinite(courseId) || courseId <= 0) {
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
  app.get('/api/content', async (req, res) => {
    const courseId = Number(req.query.courseId);
    const folderId = Number(req.query.folderId ?? 0);
    const force = req.query.refresh === '1';
    if (!Number.isFinite(courseId) || courseId <= 0 || !Number.isFinite(folderId) || folderId < 0) {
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
  app.get('/api/batch-tree', async (req, res) => {
    const courseId = Number(req.query.courseId);
    if (!Number.isFinite(courseId) || courseId <= 0) {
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
  app.get('/api/live', async (req, res) => {
    const courseId = Number(req.query.courseId);
    const type = String(req.query.type ?? '1');
    if (!Number.isFinite(courseId) || courseId <= 0 || !/^[0-9]+$/.test(type)) {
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
  app.get('/api/resolve', async (req, res) => {
    const courseId = Number(req.query.courseId);
    const contentId = Number(req.query.contentId);
    const extras = req.query.extras === '1' ? '&extras=1' : '';
    if (!Number.isFinite(courseId) || courseId <= 0 || !Number.isFinite(contentId) || contentId <= 0) {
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
  app.get('/api/comments', async (req, res) => {
    const courseId = Number(req.query.courseId);
    const contentId = Number(req.query.contentId);
    if (!Number.isFinite(courseId) || !Number.isFinite(contentId)) {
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

  app.post('/api/comments', (req, res) => {
    const { courseId, contentId, authorName, body, parentId } = req.body ?? {};
    const cId = Number(courseId);
    const ctId = Number(contentId);
    const cleanBody = String(body ?? '').trim().slice(0, 1000);
    const cleanName = String(authorName ?? 'Student').trim().slice(0, 60) || 'Student';
    if (!Number.isFinite(cId) || !Number.isFinite(ctId) || !cleanBody) {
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
      parentId: Number(parentId) || 0,
      likes: 0,
      createdAt: new Date().toISOString(),
    };
    all.unshift(newComment);
    saveLocalComments(all);
    res.status(201).json({ success: true, data: newComment });
  });

  // 8. Mock tests & grading
  app.get('/api/test', async (req, res) => {
    const courseId = Number(req.query.courseId);
    const contentId = Number(req.query.contentId);
    if (!Number.isFinite(courseId) || !Number.isFinite(contentId)) {
      return res.status(400).json({ ok: false, reason: 'Invalid test parameters' });
    }
    try {
      const result = await fetchUpstreamJson(
        `/api/test?courseId=${courseId}&contentId=${contentId}`,
        {
          cacheKey: `test_${courseId}_${contentId}`,
          ttlMs: 10 * 60 * 1000,
          timeoutMs: 30000,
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

  app.post('/api/test/grade', async (req, res) => {
    try {
      const result = await fetchUpstreamJson('/api/test/grade', {
        method: 'POST',
        body: JSON.stringify(req.body ?? {}),
        timeoutMs: 25000,
      });
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({ ok: false, reason: 'Unable to submit test grade right now.' });
    }
  });

  // 9. Stream access key status & catalog counts
  app.get('/api/key-status', async (req, res) => {
    const rotate = req.query.rotate === '1';
    try {
      const result = await fetchUpstreamJson(
        `/api/key-status${rotate ? '?rotate=1' : ''}`,
        {
          cacheKey: rotate ? undefined : 'key_status',
          ttlMs: 60 * 1000,
          forceRefresh: rotate,
        }
      );
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({
        key: { hasKey: false, masked: 'HS-****-****', expiresAt: null, expired: true },
        catalog: { batches: 70, folders: 10476, items: 40532, videos: 17719, pdfs: 21370, tests: 1443 },
      });
    }
  });

  // 10. Ping health check
  app.get('/api/ping', (_req, res) => {
    res.json({ ok: true, service: 'HIRU STYDY', ts: Date.now() });
  });

  // 11. Safe PDF / Media download proxy (prevents CORS issues on inline PDF preview & downloads)
  app.get('/api/pdf-proxy', async (req, res) => {
    const rawUrl = String(req.query.url ?? '');
    const download = req.query.download === '1';
    const filename = String(req.query.name ?? 'hiru-stydy-notes.pdf')
      .replace(/[^a-zA-Z0-9._ -]/g, '')
      .slice(0, 120) || 'hiru-stydy-notes.pdf';

    if (!rawUrl || !isAllowedMediaUrl(rawUrl)) {
      return res.status(400).json({ error: 'Disallowed or invalid media URL' });
    }

    try {
      const upstream = await fetch(rawUrl, {
        headers: { 'User-Agent': 'HIRU-STYDY-Server/1.0' },
      });
      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: 'Upstream file fetch failed' });
      }
      const contentType = upstream.headers.get('content-type') || 'application/pdf';
      res.setHeader('Content-Type', contentType);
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

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HIRU STYDY server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

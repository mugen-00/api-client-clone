const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.argv[2] || process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const HISTORY_LIMIT = 100;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// ---------- history storage (local JSON file) ----------

function readHistory() {
  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeHistory(entries) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(entries, null, 2));
}

// ---------- helpers ----------

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// ---------- built-in mock API ----------

const MOCK_USERS = [
  { id: 1, name: 'Ada Lovelace', email: 'ada@analytical.engine', role: 'admin' },
  { id: 2, name: 'Grace Hopper', email: 'grace@navy.mil', role: 'engineer' },
  { id: 3, name: 'Alan Turing', email: 'alan@bletchley.park', role: 'engineer' },
  { id: 4, name: 'Katherine Johnson', email: 'katherine@nasa.gov', role: 'analyst' },
];

async function handleMock(req, res, pathname) {
  if (pathname === '/mock/users' && req.method === 'GET') {
    return sendJson(res, 200, { count: MOCK_USERS.length, users: MOCK_USERS });
  }
  const userMatch = pathname.match(/^\/mock\/users\/(\d+)$/);
  if (userMatch && req.method === 'GET') {
    const user = MOCK_USERS.find((u) => u.id === Number(userMatch[1]));
    if (user) return sendJson(res, 200, user);
    return sendJson(res, 404, { error: 'user not found' });
  }
  if (pathname === '/mock/echo' && req.method === 'POST') {
    const raw = await readBody(req);
    let echoed = raw;
    try {
      echoed = JSON.parse(raw);
    } catch {
      /* echo as string */
    }
    return sendJson(res, 200, {
      echoed,
      receivedContentType: req.headers['content-type'] || null,
      bytes: Buffer.byteLength(raw),
    });
  }
  if (pathname === '/mock/slow' && req.method === 'GET') {
    await new Promise((r) => setTimeout(r, 800));
    return sendJson(res, 200, { message: 'sorry for the wait', delayMs: 800 });
  }
  if (pathname === '/mock/missing') {
    return sendJson(res, 404, { error: 'this endpoint always 404s' });
  }
  return sendJson(res, 404, { error: `no mock route: ${req.method} ${pathname}` });
}

// ---------- proxy: fire the user's request server-side (no CORS) ----------

async function handleSend(req, res) {
  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch {
    return sendJson(res, 400, { error: 'invalid JSON payload' });
  }

  const { method = 'GET', url = '', headers = [], body = '' } = payload;
  if (!/^https?:\/\//i.test(url)) {
    return sendJson(res, 400, { error: 'URL must start with http:// or https://' });
  }

  const outHeaders = {};
  for (const h of headers) {
    if (h && h.key && h.key.trim()) outHeaders[h.key.trim()] = h.value || '';
  }

  const init = { method, headers: outHeaders, redirect: 'follow' };
  if (method !== 'GET' && method !== 'HEAD' && body) init.body = body;

  const started = Date.now();
  let result;
  try {
    const resp = await fetch(url, init);
    const text = await resp.text();
    const respHeaders = {};
    resp.headers.forEach((v, k) => {
      respHeaders[k] = v;
    });
    result = {
      ok: true,
      status: resp.status,
      statusText: resp.statusText,
      timeMs: Date.now() - started,
      size: Buffer.byteLength(text),
      headers: respHeaders,
      body: text,
    };
  } catch (err) {
    result = {
      ok: false,
      error: err.cause ? `${err.message}: ${err.cause.message || err.cause.code}` : err.message,
      timeMs: Date.now() - started,
    };
  }

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    request: { method, url, headers, body },
    status: result.ok ? result.status : null,
    timeMs: result.timeMs,
  };
  const history = readHistory();
  history.unshift(entry);
  writeHistory(history.slice(0, HISTORY_LIMIT));

  return sendJson(res, 200, result);
}

// ---------- static files ----------

function serveStatic(res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  const file = path.join(PUBLIC_DIR, path.normalize(rel));
  if (!file.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('forbidden');
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------- router ----------

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (pathname.startsWith('/mock/')) return await handleMock(req, res, pathname);
    if (pathname === '/api/send' && req.method === 'POST') return await handleSend(req, res);
    if (pathname === '/api/history' && req.method === 'GET') {
      return sendJson(res, 200, readHistory());
    }
    if (pathname === '/api/history' && req.method === 'DELETE') {
      writeHistory([]);
      return sendJson(res, 200, { cleared: true });
    }
    return serveStatic(res, pathname);
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`api-client-clone running at http://localhost:${PORT}`);
});

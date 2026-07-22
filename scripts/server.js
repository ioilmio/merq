import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = normalize(join(__dirname, '..'));
const DATA_DIR = join(ROOT, 'data');
const DATA_PATH = join(DATA_DIR, 'bookings.json');
const PORT = Number(process.env.PORT ?? 8080);

function readData() {
  if (!existsSync(DATA_PATH)) {
    return { bookings: [], rooms: [], nextId: 1 };
  }
  return JSON.parse(readFileSync(DATA_PATH, 'utf-8'));
}

function writeData(snapshot) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(DATA_PATH, JSON.stringify(snapshot, null, 2));
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function serveStatic(pathname, res) {
  let filePath = join(ROOT, pathname);
  if (pathname === '/') {
    filePath = join(ROOT, 'ui', 'index.html');
  }

  const normalized = normalize(filePath);
  if (!normalized.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!existsSync(normalized) || !statSync(normalized).isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = extname(normalized);
  const contentType = MIME[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  res.end(readFileSync(normalized));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (pathname === '/api/data') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(readData()));
      return;
    }
    if (req.method === 'POST') {
      try {
        const snapshot = await readJsonBody(req);
        writeData(snapshot);
        res.writeHead(204);
        res.end();
      } catch (err) {
        res.writeHead(400);
        res.end('Invalid JSON');
      }
      return;
    }
    res.writeHead(405);
    res.end('Method not allowed');
    return;
  }

  serveStatic(pathname, res);
});

server.listen(PORT, () => {
  console.log(`Server running at http://127.0.0.1:${PORT}/`);
});

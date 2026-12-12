/**
 * Simulador local de Drive para probar la subida de extremo a extremo.
 *   node tests/mock-drive.js <Codigo.gs> <carpeta-de-salida> [puerto]
 * Ejecuta el script REAL de Apps Script con los servicios de Google simulados y
 * sirve la app apuntando a él. Falla a propósito el primer envío para probar el reintento.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

/** Carga Codigo.gs con DriveApp, Utilities y ContentService simulados. */
export function loadScript(file, saved) {
  const folder = {
    getName: () => 'simulada',
    getFilesByName: (n) => ({ hasNext: () => saved.has(n) }),
    createFile: (blob) => { saved.set(blob.name, blob); },
  };
  const ctx = vm.createContext({
    console,
    DriveApp: { getFolderById: () => folder },
    Utilities: {
      // Apps Script devuelve bytes con signo (-128..127)
      base64Decode: (s) => Array.from(new Int8Array(Buffer.from(s, 'base64'))),
      newBlob: (bytes, type, name) => ({ bytes, type, name }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }),
    },
  });
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  return { post: (contents) => JSON.parse(ctx.doPost({ postData: { contents } }).text), folder };
}

const self = fileURLToPath(import.meta.url);
if (path.resolve(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), '..');
  const [script, out, port = '8090'] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const saved = new Map();
  const { post } = loadScript(script, saved);
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  let posts = 0;
  let reply = '';

  // Otro puerto = otro origen, como en producción (CORS real).
  http.createServer((req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
    if (req.method === 'GET') { res.writeHead(200, cors); res.end(reply); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(); return; } // sin preflight, igual que Google
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      if (++posts === 1) { res.writeHead(500); res.end(); console.log('envío 1: fallo simulado'); return; }
      const result = post(Buffer.concat(chunks).toString('utf8'));
      for (const [name, blob] of saved) fs.writeFileSync(path.join(out, path.basename(name)), Buffer.from(Int8Array.from(blob.bytes).buffer));
      console.log(`envío ${posts}:`, JSON.stringify(result), [...saved.keys()].join(', '));
      reply = JSON.stringify(result);
      res.writeHead(302, { 'Access-Control-Allow-Origin': '*', Location: '/reply' }); // Google responde redirigiendo
      res.end();
    });
  }).listen(Number(port) + 1, '127.0.0.1');

  http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(root, rel === '/' ? 'index.html' : rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    let body = fs.readFileSync(file);
    if (rel === '/config/campaign.js') body = body.toString().replace(/endpoint: '[^']*'/, `endpoint: 'http://localhost:${Number(port) + 1}/exec'`);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  }).listen(Number(port), '127.0.0.1', () => console.log(`http://localhost:${port}`));
}

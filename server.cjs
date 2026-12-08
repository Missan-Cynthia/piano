const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

const assets = new Map([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/piano.js', 'text/javascript; charset=utf-8'],
  ['/sw.js', 'text/javascript; charset=utf-8'],
  ['/manifest.webmanifest', 'application/manifest+json'],
  ['/icon-192.png', 'image/png'],
  ['/icon-512.png', 'image/png'],
  ['/icon-maskable-512.png', 'image/png']
]);
const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const asset = pathname === '/' ? '/index.html' : pathname;
  if (!assets.has(asset)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const data = await fs.readFile(path.join(__dirname, asset.slice(1)));
    response.writeHead(200, {'Content-Type': assets.get(asset), 'Cache-Control': 'no-cache'}).end(data);
  } catch {
    response.writeHead(500).end();
  }
});
server.listen(4173, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:4173/';
  console.log('Piano is available at ' + url);
  if (process.platform === 'win32' && !process.argv.includes('--no-open')) {
    spawn('explorer.exe', [url], {stdio:'ignore'}).on('error', () => {});
  }
});

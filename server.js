// Anivio server — Node.js, no dependencies (Railway).
// System like Sedhok: App -> Cloudflare Worker (anivio-api) -> Railway -> MongoDB.
const http = require('http');
const PORT = process.env.PORT || 3000;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (url.pathname === '/health') {
    res.writeHead(200);
    return res.end(JSON.stringify({ ok: true, service: 'anivio-server', time: new Date().toISOString() }));
  }
  if (url.pathname === '/') {
    res.writeHead(200);
    return res.end(JSON.stringify({ ok: true, name: 'Anivio API', version: '0.1.0' }));
  }
  res.writeHead(404);
  res.end(JSON.stringify({ ok: false, error: 'not_found', path: url.pathname }));
});
server.listen(PORT, () => console.log('anivio-server listening on', PORT));

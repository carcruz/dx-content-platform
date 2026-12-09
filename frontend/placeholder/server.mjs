// Placeholder server (Wave 0). Implements only the health contract from
// docs/specs/S01-platform-compose.md. Replaced by the Next.js app (S09).
import http from 'node:http';

const cmsUrl = process.env.CMS_INTERNAL_URL ?? 'http://cms:8080';

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/api/health') return json(res, 200, { status: 'ok', placeholder: true });
  if (path === '/api/health/ready') {
    try {
      const upstream = await fetch(`${cmsUrl}/health`, { signal: AbortSignal.timeout(3000) });
      return json(res, upstream.ok ? 200 : 503, { status: upstream.ok ? 'ok' : 'degraded', checks: { cms: upstream.ok ? 'ok' : 'fail' } });
    } catch {
      return json(res, 503, { status: 'degraded', checks: { cms: 'fail' } });
    }
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><html lang="en"><title>Knowledge Hub</title><h1>Knowledge Hub</h1><p>Frontend placeholder: the Next.js app is built by spec S09.</p></html>');
});

server.listen(3000, () => console.log(JSON.stringify({ level: 'info', service: 'frontend', msg: 'placeholder listening on 3000' })));

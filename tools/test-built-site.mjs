// Serve dist/ on loopback with media from CloudFront (or media/ when
// LOCAL_MEDIA=1) and run the browser checks against it.
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { mediaPrefixes, mime } from './delivery-plan.mjs';
const root = path.resolve('dist');
const deployment = JSON.parse(
  await fs.readFile('infra/deployment.json', 'utf8'),
);
const { objects } = JSON.parse(await fs.readFile('data/media.json', 'utf8'));
const local = process.env.LOCAL_MEDIA === '1';
const published = new Map(
  deployment.deliveryUrl
    ? Object.keys(objects).map((key) => [
        `/${key}`,
        new URL(key, deployment.deliveryUrl).href,
      ])
    : [],
);
// Each published file is read from the live site once a run, then served from
// memory: every page load asks for its artwork again, and that is our own server.
const media = new Map();
let mediaRequests = 0;
let mediaFetches = 0;
async function fetchMedia(url) {
  mediaFetches += 1;
  const response = await fetch(url);
  return {
    ok: response.ok,
    status: response.status,
    type: response.headers.get('content-type') || 'application/octet-stream',
    body: Buffer.from(await response.arrayBuffer()),
  };
}
async function readMedia(url) {
  mediaRequests += 1;
  if (!media.has(url)) media.set(url, fetchMedia(url));
  try {
    const file = await media.get(url);
    if (!file.ok) media.delete(url); // a failed answer is asked for again
    return file;
  } catch (error) {
    media.delete(url);
    throw error;
  }
}
const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(
      new URL(req.url, 'http://localhost').pathname,
    );
    const key = name.slice(1);
    if (mediaPrefixes.some((prefix) => key.startsWith(prefix))) {
      if (local) {
        const target = path.resolve('media', key);
        if (!target.startsWith(path.resolve('media') + path.sep))
          throw new Error('outside');
        res.writeHead(200, {
          'content-type':
            mime[path.extname(target)] || 'application/octet-stream',
        });
        res.end(await fs.readFile(target));
        return;
      }
      const mediaUrl = published.get(name);
      if (!mediaUrl) throw new Error('unpublished media');
      const file = await readMedia(mediaUrl);
      res.writeHead(file.status, { 'content-type': file.type });
      res.end(file.body);
      return;
    }
    const target = path.resolve(
      root,
      '.' + name + (name.endsWith('/') ? 'index.html' : ''),
    );
    if (!target.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    res.writeHead(200, {
      'content-type': mime[path.extname(target)] || 'application/octet-stream',
    });
    res.end(await fs.readFile(target));
  } catch {
    res.writeHead(404).end('Not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const child = spawn(process.execPath, ['tools/check-site.mjs'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    SITE_TEST_URL: `http://127.0.0.1:${server.address().port}`,
  },
});
try {
  process.exitCode = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
} finally {
  if (!local)
    console.log(
      `Published media: ${mediaRequests} requests, ${mediaFetches} read from the live site`,
    );
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

import { createServer } from 'node:http';
import { open, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { evaluate, sample } from './rules.ts';

const MAX_FILE = 512 * 1024;
const assets = new Map([
  ['/', ['index.html', 'text/html']], ['/app.js', ['app.js', 'text/javascript']], ['/style.css', ['style.css', 'text/css']],
]);

function split(name: string) {
  const rows = sample();
  if (name === 'calibration') return rows.slice(0, 240);
  if (name === 'holdout') return rows.slice(240);
  throw new Error('Choose calibration or holdout.');
}

function threshold(raw: string) {
  if (!/^\d{1,3}$/.test(raw) || Number(raw) > 101) throw new Error('Threshold must be from 0 to 101.');
  return Number(raw);
}

async function file(path: string) {
  const source = await open(path);
  try {
    const info = await source.stat();
    if (!info.isFile() || info.size > MAX_FILE) throw new Error('Choose a regular JSON file of at most 512 KiB.');
    const buffer = Buffer.alloc(MAX_FILE + 1);
    let used = 0;
    while (used < buffer.length) {
      const { bytesRead } = await source.read(buffer, used, buffer.length - used, null);
      if (!bytesRead) break;
      used += bytesRead;
    }
    if (used > MAX_FILE) throw new Error('The JSON file exceeds 512 KiB.');
    return JSON.parse(buffer.subarray(0, used).toString('utf8'));
  } finally {
    await source.close();
  }
}

export function server() {
  return createServer(async (request, response) => {
    function send(status: number, payload: Buffer | object, mime = 'application/json') {
      response.writeHead(status, { 'Content-Type': mime + '; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'" });
      response.end(Buffer.isBuffer(payload) ? payload : JSON.stringify(payload));
    }
    try {
      if (request.method !== 'GET') return send(405, { error: 'Use GET.' });
      const target = new URL(request.url ?? '/', 'http://127.0.0.1');
      const asset = assets.get(target.pathname);
      if (asset) return send(200, await readFile(new URL('./web/' + asset[0], import.meta.url)), asset[1]);
      if (target.pathname === '/api/evaluate') {
        const cohort = target.searchParams.get('cohort') ?? 'holdout';
        const point = threshold(target.searchParams.get('threshold') ?? '45');
        return send(200, { cohort, ...evaluate(split(cohort), point) });
      }
      return send(404, { error: 'Unknown route.' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to complete the request.';
      if (!response.headersSent) send(400, { error: message });
    }
  });
}

async function main(args: string[]) {
  const [command, first, second] = args;
  if (command === 'serve' && args.length <= 2) {
    const port = Number(first ?? '8209');
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Choose a port from 1 to 65535.');
    server().listen(port, '127.0.0.1', () => process.stdout.write('SignalReview is available at http://127.0.0.1:' + port + '/\n'));
  } else if (command === 'demo' && args.length <= 3) {
    console.log(JSON.stringify(evaluate(split(second ?? 'holdout'), threshold(first ?? '45')), null, 2));
  } else if (command === 'evaluate' && args.length === 3) {
    console.log(JSON.stringify(evaluate(await file(first), threshold(second)), null, 2));
  } else {
    throw new Error('Use demo [THRESHOLD] [holdout|calibration], evaluate FILE THRESHOLD, or serve [PORT].');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error: Error) => {
    console.error('SignalReview: ' + error.message);
    process.exitCode = 1;
  });
}

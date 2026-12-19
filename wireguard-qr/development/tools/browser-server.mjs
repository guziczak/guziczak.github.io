import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const root = new URL('../../', import.meta.url);
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json'
};

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const match = /^\/wireguard-qr\/(index\.html|manifest\.webmanifest|sw\.js|app\.js|styles\.css|assets\/[\w-]+\.(?:js|css|svg|png))?$/.exec(pathname);
  if (match) {
    try {
      const file = match[1] || 'index.html';
      const body = await readFile(new URL(file, root));
      response.writeHead(200, {
        'Content-Type': types[extname(file)], 'Cache-Control': 'no-store'
      });
      return response.end(body);
    } catch { /* Missing shell files should also fail offline installation. */ }
  }
  response.writeHead(404);
  response.end();
}).listen(4189, '127.0.0.1');

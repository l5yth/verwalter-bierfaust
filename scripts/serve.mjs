// SPDX-FileCopyrightText: 2026-2027 l5yth
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

/**
 * `npm run serve`: serve a built site at `/verwalter-bierfaust/`, the path
 * GitHub Pages gives it (SPEC K17). The end-to-end tests serve their builds
 * with {@link createSiteServer}.
 *
 * @module serve
 */

import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

/**
 * @typedef {import('node:http').Server} Server
 * @typedef {import('node:http').IncomingMessage} IncomingMessage
 * @typedef {import('node:http').ServerResponse} ServerResponse
 */

/** The path the site lives under. */
export const BASE = '/verwalter-bierfaust/';

/**
 * Content types by file extension.
 *
 * @type {Record<string, string>}
 */
export const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Answer with a short text.
 *
 * @param {ServerResponse} response The response.
 * @param {number} status HTTP status.
 * @param {string} text The body.
 * @returns {void}
 */
function sendText(response, status, text) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(text);
}

/**
 * Answer with a redirect.
 *
 * @param {ServerResponse} response The response.
 * @param {string} location Where to.
 * @returns {void}
 */
function redirect(response, location) {
  response.writeHead(301, { Location: location });
  response.end();
}

/**
 * Answer one request from the files under a root folder.
 *
 * @param {string} root Absolute path of the site folder.
 * @param {IncomingMessage} request The request.
 * @param {ServerResponse} response The response.
 * @returns {Promise<void>} Settles when answered.
 */
export async function answer(root, request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendText(response, 405, 'method not allowed\n');
    return;
  }
  let path;
  try {
    path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    sendText(response, 400, 'bad request\n');
    return;
  }
  if (path === BASE.slice(0, -1)) {
    redirect(response, BASE);
    return;
  }
  if (!path.startsWith(BASE)) {
    sendText(response, 404, 'not found\n');
    return;
  }
  const rest = path.slice(BASE.length);
  const file = resolve(root, rest === '' || rest.endsWith('/') ? `${rest}index.html` : rest);
  if (!file.startsWith(root + sep)) {
    sendText(response, 404, 'not found\n');
    return;
  }
  let info;
  try {
    info = await stat(file);
  } catch {
    sendText(response, 404, 'not found\n');
    return;
  }
  if (info.isDirectory()) {
    redirect(response, `${path}/`);
    return;
  }
  const body = await readFile(file);
  response.writeHead(200, {
    'Content-Type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}

/**
 * A server for a built site, not yet listening.
 *
 * @param {string} root The site folder.
 * @returns {Server} Serves the folder at {@link BASE}.
 */
export function createSiteServer(root) {
  const base = resolve(root);
  return createServer((request, response) => {
    void answer(base, request, response);
  });
}

/**
 * Serve a site folder and print its address.
 *
 * @param {{ root: string, port: number, log?: (line: string) => void }} options
 *   The folder, the port (0 picks a free one) and where to print the address.
 * @returns {Promise<Server>} The listening server.
 */
export function startServer({ root, port, log = console.log }) {
  const server = createSiteServer(root);
  return new Promise((done) => {
    server.listen(port, '127.0.0.1', () => {
      const address = /** @type {import('node:net').AddressInfo} */ (server.address());
      log(`http://127.0.0.1:${address.port}${BASE}`);
      done(server);
    });
  });
}

if (import.meta.main) await startServer({ root: process.argv[2] ?? '_site', port: 8080 });

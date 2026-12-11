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

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { BASE, startServer } from '../../scripts/serve.mjs';

/**
 * Send a raw request, so that paths reach the server unnormalized.
 *
 * @param {number} port Server port.
 * @param {string} path Request path.
 * @param {string} [method] Request method.
 * @returns {Promise<{ status: number, type: string, location: string, body: string }>} The answer.
 */
function ask(port, path, method = 'GET') {
  return new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () =>
        done({
          status: res.statusCode ?? 0,
          type: String(res.headers['content-type'] ?? ''),
          location: String(res.headers.location ?? ''),
          body,
        }),
      );
    });
    req.on('error', fail);
    req.end();
  });
}

describe('serve', () => {
  /** @type {string} */
  let root;
  /** @type {import('node:http').Server} */
  let server;
  /** @type {number} */
  let port;
  /** @type {string[]} */
  const printed = [];

  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'vb-serve-'));
    await mkdir(join(root, 'data'));
    await mkdir(join(root, 'sub'));
    await writeFile(join(root, 'index.html'), '<!doctype html><title>t</title>');
    await writeFile(join(root, 'data', 'stock.json'), '{"format":1}');
    await writeFile(join(root, 'blob.bin'), 'x');
    server = await startServer({ root, port: 0, log: (line) => printed.push(line) });
    port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
  });

  after(async () => {
    await new Promise((done) => server.close(done));
    await rm(root, { recursive: true, force: true });
  });

  test('prints its address', () => {
    assert.deepEqual(printed, [`http://127.0.0.1:${port}${BASE}`]);
  });

  test('serves the site under /verwalter-bierfaust/', async () => {
    const page = await ask(port, BASE);
    assert.equal(page.status, 200);
    assert.equal(page.type, 'text/html; charset=utf-8');
    assert.match(page.body, /<title>t<\/title>/);
    const data = await ask(port, `${BASE}data/stock.json`);
    assert.equal(data.type, 'application/json; charset=utf-8');
    assert.equal(data.body, '{"format":1}');
    assert.equal((await ask(port, `${BASE}blob.bin`)).type, 'application/octet-stream');
    const head = await ask(port, BASE, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.body, '');
  });

  test('redirects the bare base and folders to their slash form', async () => {
    const bare = await ask(port, '/verwalter-bierfaust');
    assert.equal(bare.status, 301);
    assert.equal(bare.location, BASE);
    const folder = await ask(port, `${BASE}sub`);
    assert.equal(folder.status, 301);
    assert.equal(folder.location, `${BASE}sub/`);
  });

  test('answers 404 outside the base, for missing files and for paths leaving the root', async () => {
    assert.equal((await ask(port, '/elsewhere')).status, 404);
    assert.equal((await ask(port, `${BASE}missing.js`)).status, 404);
    assert.equal((await ask(port, `${BASE}..%2f..%2fetc%2fpasswd`)).status, 404);
  });

  test('refuses other methods and broken paths', async () => {
    assert.equal((await ask(port, BASE, 'POST')).status, 405);
    assert.equal((await ask(port, `${BASE}%E0%A4%A`)).status, 400);
  });
});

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
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { BuildError } from '../../../scripts/lib/errors.mjs';
import {
  CACHE_MAX_AGE_MS,
  cachedTransport,
  fixtureFile,
  fixtureTransport,
  networkFetcher,
  RETRY_DELAY_MS,
  readCacheEntry,
  retryDelay,
  USER_AGENT,
} from '../../../scripts/lib/net.mjs';
import { FIXTURE, NOW, tempDir } from './helpers.js';

const HOUSES = 'https://umbralmarket.com/api/forever/v1/houses?region=eu';
const ITEMS = 'https://umbralmarket.com/api/forever/v1/items?region=eu&set=D&faction=horde';
const TOOLTIP = 'https://umbralmarket.com/api/forever/v1/item/2770/tooltip?loc=de';
const ICON = 'https://render.worldofwarcraft.com/eu/icons/56/inv_ore_copper_01.jpg';

/**
 * A fake fetch that plays a script: a number is a status, an Error is thrown,
 * an object gives status and headers.
 *
 * @param {Array<number | Error | { status: number, headers: Record<string, string> }>} steps The script.
 * @param {Array<{ url: string, init: any }>} [calls] Receives every call.
 * @returns {(url: string, init: any) => Promise<Response>} The fake.
 */
function scripted(steps, calls = []) {
  return async (url, init) => {
    calls.push({ url, init });
    const step = steps.shift();
    if (step instanceof Error) {
      throw step;
    }
    const { status, headers = {} } =
      typeof step === 'number' ? { status: step } : (step ?? { status: 200 });
    return new Response(`body ${status}`, { status, headers });
  };
}

/**
 * A fetcher over a scripted fetch, recording the waits.
 *
 * @param {Array<number | Error | { status: number, headers: Record<string, string> }>} steps The script.
 * @returns {{ fetcher: import('../../../scripts/lib/net.mjs').Fetcher, sleeps: number[], calls: any[] }} The parts.
 */
function setup(steps) {
  /** @type {number[]} */
  const sleeps = [];
  /** @type {any[]} */
  const calls = [];
  const fetcher = networkFetcher({
    fetch: scripted(steps, calls),
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    now: () => NOW,
  });
  return { fetcher, sleeps, calls };
}

describe('network', () => {
  test('C9a every request carries the User-Agent', async () => {
    const { fetcher, calls } = setup([200, 200]);
    await fetcher.get(HOUSES);
    await fetcher.get(ITEMS);
    assert.deepEqual(
      calls.map((c) => c.init.headers['User-Agent']),
      [USER_AGENT, USER_AGENT],
    );
    assert.equal(USER_AGENT, 'verwalter-bierfaust (+https://github.com/l5yth/verwalter-bierfaust)');
  });

  test('C9b no request starts before the one before it has finished', async () => {
    let inflight = 0;
    let most = 0;
    const fetcher = networkFetcher({
      fetch: async () => {
        inflight += 1;
        most = Math.max(most, inflight);
        await new Promise((done) => setTimeout(done, 5));
        inflight -= 1;
        return new Response('ok', { status: 200 });
      },
      sleep: async () => {},
      now: () => NOW,
    });
    const answers = await Promise.all([
      fetcher.get(HOUSES),
      fetcher.get(ITEMS),
      fetcher.get(TOOLTIP),
    ]);
    assert.equal(most, 1);
    assert.equal(fetcher.requests(), 3);
    assert.deepEqual(
      answers.map((a) => a.body.toString()),
      ['ok', 'ok', 'ok'],
    );
  });

  test('C9c a network error is retried once after 5 seconds', async () => {
    const { fetcher, sleeps } = setup([new Error('reset'), 200]);
    const answer = await fetcher.get(HOUSES);
    assert.equal(answer.status, 200);
    assert.equal(answer.body.toString(), 'body 200');
    assert.deepEqual(sleeps, [RETRY_DELAY_MS]);
    assert.equal(RETRY_DELAY_MS, 5000);
  });

  test('C9c a 429 is retried once after Retry-After seconds', async () => {
    const { fetcher, sleeps } = setup([{ status: 429, headers: { 'Retry-After': '7' } }, 200]);
    assert.equal((await fetcher.get(HOUSES)).status, 200);
    assert.deepEqual(sleeps, [7000]);
  });

  test('C9c a 5xx is retried once; a second 5xx is handed on', async () => {
    const { fetcher, sleeps, calls } = setup([503, 502]);
    assert.equal((await fetcher.get(HOUSES)).status, 502);
    assert.deepEqual(sleeps, [5000]);
    assert.equal(calls.length, 2);
  });

  test('C9c a second network error fails the build; later requests still run', async () => {
    const { fetcher } = setup([new Error('boom'), new Error('boom'), 200]);
    await assert.rejects(fetcher.get(HOUSES), new BuildError(`GET ${HOUSES} failed: boom`));
    assert.equal((await fetcher.get(ITEMS)).status, 200);
  });

  test('C9c a 404 is not retried', async () => {
    const { fetcher, sleeps, calls } = setup([404]);
    assert.equal((await fetcher.get(TOOLTIP)).status, 404);
    assert.deepEqual(sleeps, []);
    assert.equal(calls.length, 1);
  });

  test('C9c Retry-After in seconds or as a date', () => {
    assert.equal(retryDelay(null, NOW), 5000);
    assert.equal(retryDelay(' 3 ', NOW), 3000);
    assert.equal(retryDelay(new Date(NOW + 10_000).toUTCString(), NOW), 10_000);
    assert.equal(retryDelay(new Date(NOW - 10_000).toUTCString(), NOW), 0);
    assert.equal(retryDelay('soon', NOW), 5000);
  });
});

describe('fixtures', () => {
  /** @type {string} */
  let dir;

  before(async () => {
    dir = await tempDir();
    await mkdir(join(dir, 'icons', 'inv_ore_copper_01.jpg'), { recursive: true });
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test('URLs map to fixture files by region, set, faction, item and language', () => {
    assert.equal(fixtureFile(HOUSES), 'umbral/houses-eu.json');
    assert.equal(fixtureFile(ITEMS), 'umbral/items-eu-D-horde.json');
    assert.equal(fixtureFile(TOOLTIP), 'umbral/tooltip-2770-de.json');
    assert.equal(fixtureFile(ICON), 'icons/inv_ore_copper_01.jpg');
    assert.equal(fixtureFile('https://example.test/'), null);
  });

  test('a fixture file answers 200, a missing one or an unknown URL 404', async () => {
    const transport = fixtureTransport(FIXTURE);
    assert.equal((await transport.get(HOUSES)).status, 200);
    assert.equal((await transport.cached('icon-x', ICON)).status, 200);
    const missing = await transport.get(
      'https://umbralmarket.com/api/forever/v1/item/4632/tooltip?loc=en',
    );
    assert.equal(missing.status, 404);
    assert.equal((await transport.get('https://example.test/')).status, 404);
    assert.equal(transport.requests(), 4);
  });

  test('an unreadable fixture file fails', async () => {
    await assert.rejects(fixtureTransport(dir).get(ICON), { code: 'EISDIR' });
  });
});

describe('cache', () => {
  /** @type {string} */
  let dir;

  before(async () => {
    dir = await tempDir();
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test('C9e answers are kept for less than 30 days, 404s included', async () => {
    // Written out, not taken from the module: a wrong age there must fail here.
    const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
    assert.equal(CACHE_MAX_AGE_MS, THIRTY_DAYS);
    let now = NOW;
    /** @type {string[]} */
    const asked = [];
    /** @type {Record<string, number>} */
    const statuses = { [TOOLTIP]: 200, [ICON]: 404, [ITEMS]: 500 };
    const transport = cachedTransport(
      {
        get: async (url) => {
          asked.push(url);
          return { status: statuses[url], body: Buffer.from(`at ${now}`) };
        },
        requests: () => asked.length,
      },
      { dir: join(dir, 'c'), now: () => now },
    );
    assert.equal((await transport.cached('tooltip-2770-de', TOOLTIP)).body.toString(), `at ${NOW}`);
    assert.equal((await transport.cached('icon-inv_ore_copper_01', ICON)).status, 404);
    now = NOW + THIRTY_DAYS - 1;
    assert.equal((await transport.cached('tooltip-2770-de', TOOLTIP)).body.toString(), `at ${NOW}`);
    assert.equal((await transport.cached('icon-inv_ore_copper_01', ICON)).status, 404);
    assert.equal(asked.length, 2);
    now = NOW + THIRTY_DAYS;
    assert.equal((await transport.cached('tooltip-2770-de', TOOLTIP)).body.toString(), `at ${now}`);
    assert.equal((await transport.cached('icon-inv_ore_copper_01', ICON)).status, 404);
    assert.equal(asked.length, 4);
    assert.equal((await transport.cached('items', ITEMS)).status, 500);
    assert.equal((await transport.cached('items', ITEMS)).status, 500);
    assert.equal((await transport.get(HOUSES)).status, undefined);
    assert.equal(transport.requests(), 7);
  });

  test('a damaged or odd cache entry is a miss', async () => {
    const c = join(dir, 'd');
    await mkdir(c, { recursive: true });
    await writeFile(join(c, 'bad.json'), '{');
    await writeFile(join(c, 'odd.json'), JSON.stringify({ t: NOW, status: 302 }));
    await writeFile(join(c, 'notime.json'), JSON.stringify({ status: 200 }));
    assert.equal(await readCacheEntry(c, 'bad', NOW), null);
    assert.equal(await readCacheEntry(c, 'odd', NOW), null);
    assert.equal(await readCacheEntry(c, 'notime', NOW), null);
    assert.equal(await readCacheEntry(c, 'none', NOW), null);
  });
});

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
import { cp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { defaultDeps, main, runBuild } from '../../../scripts/lib/build.mjs';
import {
  CONFIG,
  EXPECTED,
  EXPECTED_REAL,
  EXPECTED_SLOTS,
  FIXTURE,
  FIXTURE_INVENTORY,
  fixtureFetch,
  options,
  REAL_INVENTORY,
  readJson,
  SLOTS_INVENTORY,
  SRC,
  tempDir,
  testDeps,
} from './helpers.js';

const API = 'https://umbralmarket.com/api/forever/v1';
const HOUSES = `${API}/houses?region=eu`;
const ITEMS = `${API}/items?region=eu&set=D&faction=horde`;

/**
 * Whether a path exists.
 *
 * @param {string} path The path.
 * @returns {Promise<boolean>} `true` when it exists.
 */
async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Command-line arguments for a fixture build.
 *
 * @param {string} fixtures The fixture folder.
 * @param {string} out The output folder.
 * @param {string} [inventory] The snapshot.
 * @returns {string[]} The arguments.
 */
function argv(fixtures, out, inventory = FIXTURE_INVENTORY) {
  return ['--fixtures', fixtures, '--inventory', inventory, '--config', CONFIG, '--out', out];
}

describe('build', () => {
  /** @type {string} */
  let dir;

  before(async () => {
    dir = await tempDir();
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test('C1 the fixture builds into the expected stock.json, icons and page', async () => {
    const { deps } = testDeps();
    const result = await runBuild(options(dir, { out: join(dir, 'c1') }), deps);
    assert.deepEqual(result, { items: 12, requests: 37 });
    assert.deepStrictEqual(await readJson(join(dir, 'c1', 'data', 'stock.json')), EXPECTED);
    const icons = await readdir(join(dir, 'c1', 'icons'));
    assert.equal(icons.length, 10);
    for (const icon of icons) {
      assert.deepEqual(
        await readFile(join(dir, 'c1', 'icons', icon)),
        await readFile(join(FIXTURE, 'icons', icon)),
      );
    }
    assert.deepEqual(
      (await readdir(join(dir, 'c1'))).sort(),
      [...new Set([...(await readdir(SRC)), 'data', 'icons'])].sort(),
    );
  });

  test('C2 the real snapshot of 2026-12-11 builds into an empty vault', async () => {
    const { deps } = testDeps();
    await runBuild(options(dir, { out: join(dir, 'c2'), inventory: REAL_INVENTORY }), deps);
    assert.deepStrictEqual(await readJson(join(dir, 'c2', 'data', 'stock.json')), EXPECTED_REAL);
  });

  test('C3 a refused snapshot writes nothing', async () => {
    const path = join(dir, 'notjson.json');
    await writeFile(path, '{');
    const { deps, err } = testDeps();
    assert.equal(await main(argv(FIXTURE, join(dir, 'c3'), path), deps), 1);
    assert.deepEqual(err, [`build: ${path} is not JSON`]);
    assert.equal(await exists(join(dir, 'c3')), false);
  });

  test('RC1 empty slots and stacks pass through into stock.json', async () => {
    const { deps } = testDeps();
    const result = await runBuild(
      options(dir, { out: join(dir, 'rc1'), inventory: SLOTS_INVENTORY }),
      deps,
    );
    assert.deepEqual(result, { items: 12, requests: 37 });
    const stock = await readJson(join(dir, 'rc1', 'data', 'stock.json'));
    assert.deepStrictEqual(stock, EXPECTED_SLOTS);
    assert.equal(stock.emptySlots, 34);
    const linenBag = stock.items.find((/** @type {any} */ item) => item.id === 4238);
    assert.deepEqual(linenBag.stacks, { bank: [1] });
    assert.equal(
      stock.items.filter((/** @type {any} */ item) => 'stacks' in item).length,
      4,
      'only the four stock items with stacks carry them',
    );
  });

  test('RC2 a free of unknown places adds nothing to stock.json', async () => {
    const snapshot = await readJson(FIXTURE_INVENTORY);
    snapshot.characters[0].free = { bags: null, bank: null, void: null };
    const path = join(dir, 'nullslots.json');
    await writeFile(path, JSON.stringify(snapshot));
    const { deps } = testDeps();
    await runBuild(options(dir, { out: join(dir, 'rc2'), inventory: path }), deps);
    assert.deepStrictEqual(await readJson(join(dir, 'rc2', 'data', 'stock.json')), EXPECTED);
  });

  test('RC3 refused empty slots or stacks write nothing', async () => {
    const snapshot = await readJson(FIXTURE_INVENTORY);
    snapshot.characters[0].items[0].stacks = { bank: [20, 20] };
    const path = join(dir, 'stacksum.json');
    await writeFile(path, JSON.stringify(snapshot));
    const { deps, err } = testDeps();
    assert.equal(await main(argv(FIXTURE, join(dir, 'rc3'), path), deps), 1);
    assert.deepEqual(err, [`build: ${path}: item 2770: stacks do not match where`]);
    assert.equal(await exists(join(dir, 'rc3')), false);
  });

  test('C4 a missing house list, item list or rp set fails the build', async () => {
    await cp(FIXTURE, join(dir, 'nohouses'), { recursive: true });
    await rm(join(dir, 'nohouses', 'umbral', 'houses-eu.json'));
    await cp(FIXTURE, join(dir, 'noitems'), { recursive: true });
    await rm(join(dir, 'noitems', 'umbral', 'items-eu-D-horde.json'));
    await cp(FIXTURE, join(dir, 'norp'), { recursive: true });
    const housesPath = join(dir, 'norp', 'umbral', 'houses-eu.json');
    const houses = await readJson(housesPath);
    for (const set of houses.sets) {
      if (set.ruleset === 'rp') {
        set.ruleset = 'xx';
      }
    }
    await writeFile(housesPath, JSON.stringify(houses));
    const expected = {
      nohouses: `build: GET ${HOUSES} answered 404`,
      noitems: `build: GET ${ITEMS} answered 404`,
      norp: 'build: no set with ruleset rp in region eu',
    };
    for (const [name, line] of Object.entries(expected)) {
      const { deps, err } = testDeps();
      assert.equal(await main(argv(join(dir, name), join(dir, `c4-${name}`)), deps), 1);
      assert.deepEqual(err, [line]);
      assert.equal(await exists(join(dir, `c4-${name}`)), false);
    }
  });

  test('C5 the set is chosen by ruleset, not by letter', async () => {
    const swap = join(dir, 'swap');
    await cp(FIXTURE, swap, { recursive: true });
    const housesPath = join(swap, 'umbral', 'houses-eu.json');
    const houses = await readJson(housesPath);
    for (const set of houses.sets) {
      if (set.set === 'D') {
        set.ruleset = 'rppvp';
      } else if (set.set === 'E') {
        set.ruleset = 'rp';
      }
    }
    await writeFile(housesPath, JSON.stringify(houses));
    await rename(
      join(swap, 'umbral', 'items-eu-D-horde.json'),
      join(swap, 'umbral', 'items-eu-E-horde.json'),
    );
    const { deps } = testDeps();
    await runBuild(options(dir, { fixtures: swap, out: join(dir, 'c5') }), deps);
    const { prices } = await readJson(join(dir, 'c5', 'data', 'stock.json'));
    assert.equal(prices.set, 'E');
    assert.equal(prices.house, 124);
  });

  test('C9d a cold build makes 37 requests, a second one within 30 days 2', async () => {
    /** @type {Array<{ url: string }>} */
    const calls = [];
    const { deps } = testDeps({ fetch: fixtureFetch(FIXTURE, calls) });
    const cache = join(dir, 'c9d-cache');
    await runBuild(options(dir, { fixtures: null, cache, out: join(dir, 'c9d-1') }), deps);
    const kinds = (/** @type {Array<{ url: string }>} */ list) => ({
      houses: list.filter((c) => c.url.includes('/houses?')).length,
      items: list.filter((c) => c.url.includes('/items?')).length,
      tooltips: list.filter((c) => c.url.includes('/tooltip?')).length,
      icons: list.filter((c) => c.url.includes('/icons/56/')).length,
    });
    assert.equal(calls.length, 37);
    assert.deepEqual(kinds(calls), { houses: 1, items: 1, tooltips: 24, icons: 11 });
    assert.deepStrictEqual(await readJson(join(dir, 'c9d-1', 'data', 'stock.json')), EXPECTED);
    calls.length = 0;
    await runBuild(options(dir, { fixtures: null, cache, out: join(dir, 'c9d-2') }), deps);
    assert.equal(calls.length, 2);
    assert.deepEqual(kinds(calls), { houses: 1, items: 1, tooltips: 0, icons: 0 });
    assert.deepStrictEqual(await readJson(join(dir, 'c9d-2', 'data', 'stock.json')), EXPECTED);
  });

  test('C9i without --fixtures the build requests the real URLs', async () => {
    /** @type {Array<{ url: string }>} */
    const calls = [];
    const { deps } = testDeps({ fetch: fixtureFetch(FIXTURE, calls) });
    await runBuild(
      options(dir, { fixtures: null, cache: join(dir, 'c9i-cache'), out: join(dir, 'c9i') }),
      deps,
    );
    const urls = calls.map((c) => c.url);
    assert.equal(urls[0], HOUSES);
    assert.equal(urls[1], ITEMS);
    assert.ok(urls.includes(`${API}/item/2770/tooltip?loc=en`));
    assert.ok(urls.includes(`${API}/item/2770/tooltip?loc=de`));
    assert.ok(
      urls.includes('https://render.worldofwarcraft.com/eu/icons/56/inv_ore_copper_01.jpg'),
    );
    for (const url of urls) {
      assert.match(
        url,
        /^(https:\/\/umbralmarket\.com\/api\/forever\/v1\/|https:\/\/render\.worldofwarcraft\.com\/eu\/icons\/56\/)/,
      );
    }
  });

  test('C9j with --fixtures the global fetch is never called', async () => {
    const real = globalThis.fetch;
    let called = 0;
    globalThis.fetch = async () => {
      called += 1;
      return new Response('', { status: 500 });
    };
    try {
      const deps = { ...defaultDeps(SRC), stdout: () => {} };
      assert.equal(await main(argv(FIXTURE, join(dir, 'c9j')), deps), 0);
    } finally {
      globalThis.fetch = real;
    }
    assert.equal(called, 0);
  });

  test('C9c a house list that fails twice fails the build', async () => {
    const { deps, err } = testDeps({ fetch: async () => new Response('', { status: 503 }) });
    const args = ['--inventory', FIXTURE_INVENTORY, '--config', CONFIG, '--out', join(dir, 'x1')];
    assert.equal(await main([...args, '--cache', join(dir, 'x1-cache')], deps), 1);
    assert.deepEqual(err, [`build: GET ${HOUSES} answered 503`]);
  });

  test('C9h an item list of the wrong shape fails the build', async () => {
    /** @type {any[]} */
    const calls = [];
    const base = fixtureFetch(FIXTURE, calls);
    const { deps, err } = testDeps({
      fetch: async (/** @type {string} */ url, /** @type {any} */ init) =>
        url === ITEMS ? new Response('{"rows":[]}', { status: 200 }) : base(url, init),
    });
    const args = ['--inventory', FIXTURE_INVENTORY, '--config', CONFIG, '--out', join(dir, 'x2')];
    assert.equal(await main([...args, '--cache', join(dir, 'x2-cache')], deps), 1);
    assert.deepEqual(err, [`build: ${ITEMS}: unexpected answer`]);
  });

  test('a tooltip or icon that fails, or an icon that is no JPEG, fails the build', async () => {
    const cases = [
      ['/tooltip?', new Response('', { status: 500 }), 'answered 500'],
      ['/icons/56/', new Response('', { status: 500 }), 'answered 500'],
      ['/icons/56/', new Response('<html>', { status: 200 }), 'unexpected answer'],
    ];
    for (const [index, [part, response, ending]] of cases.entries()) {
      /** @type {any[]} */
      const calls = [];
      const base = fixtureFetch(FIXTURE, calls);
      const { deps, err } = testDeps({
        fetch: async (/** @type {string} */ url, /** @type {any} */ init) =>
          url.includes(String(part)) ? /** @type {Response} */ (response).clone() : base(url, init),
      });
      const out = join(dir, `x3-${index}`);
      const args = ['--inventory', FIXTURE_INVENTORY, '--config', CONFIG, '--out', out];
      assert.equal(await main([...args, '--cache', join(dir, `x3-cache-${index}`)], deps), 1);
      assert.equal(err.length, 1);
      assert.ok(err[0].endsWith(String(ending)), err[0]);
      assert.equal(await exists(out), false);
    }
  });

  test('main reports a build, wrong arguments and a folder it did not make', async () => {
    const ok = testDeps();
    assert.equal(await main(argv(FIXTURE, join(dir, 'm1')), ok.deps), 0);
    assert.deepEqual(ok.out, [`build: ${join(dir, 'm1')}: 12 items, 37 requests`]);
    const usage = testDeps();
    assert.equal(await main(['--nope'], usage.deps), 2);
    assert.match(usage.err[0], /^build: .*usage: node scripts\/build\.mjs/);
    await writeFile(join(dir, 'm1', 'mine.txt'), 'x');
    await rm(join(dir, 'm1', 'data'), { recursive: true });
    const mine = testDeps();
    assert.equal(await main(argv(FIXTURE, join(dir, 'm1')), mine.deps), 1);
    assert.deepEqual(mine.err, [`build: ${join(dir, 'm1')} is not a build output`]);
    assert.equal(await readFile(join(dir, 'm1', 'mine.txt'), 'utf8'), 'x');
  });

  test('the default dependencies reach the real world', async () => {
    const deps = defaultDeps(SRC);
    const real = globalThis.fetch;
    /** @type {string[]} */
    const urls = [];
    globalThis.fetch = async (url) => {
      urls.push(String(url));
      return new Response(null, { status: 204 });
    };
    try {
      assert.equal((await deps.fetch('https://example.test/', { headers: {} })).status, 204);
    } finally {
      globalThis.fetch = real;
    }
    assert.deepEqual(urls, ['https://example.test/']);
    await deps.sleep(1);
    assert.equal(typeof deps.now(), 'number');
    deps.stdout('');
    deps.stderr('');
    assert.equal(deps.src, SRC);
  });

  test('the command line builds the fixture', async () => {
    const saved = process.argv;
    process.argv = [saved[0], 'scripts/build.mjs', ...argv(FIXTURE, join(dir, 'cli'))];
    try {
      await import('../../../scripts/build.mjs');
      assert.equal(process.exitCode, 0);
    } finally {
      process.argv = saved;
      process.exitCode = undefined;
    }
    assert.deepStrictEqual(await readJson(join(dir, 'cli', 'data', 'stock.json')), EXPECTED);
  });
});

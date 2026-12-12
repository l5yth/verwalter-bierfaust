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
 * Shared paths and fakes of the build tests.
 *
 * @module test/build/helpers
 */

import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureFile } from '../../../scripts/lib/net.mjs';

/** The acceptance fixture. */
export const FIXTURE = fileURLToPath(new URL('../../fixtures/acceptance', import.meta.url));

/** The fixture's snapshot. */
export const FIXTURE_INVENTORY = join(FIXTURE, 'inventory.json');

/** The fixture's snapshot with empty slots and stacks. */
export const SLOTS_INVENTORY = join(FIXTURE, 'inventory-slots.json');

/** The real snapshot of 2026-12-11. */
export const REAL_INVENTORY = fileURLToPath(
  new URL('../../fixtures/real-2026-12-11/inventory.json', import.meta.url),
);

/** Recorded answers whose tooltips carry the game's text, with their snapshot. */
export const TEXT_FIXTURE = fileURLToPath(new URL('../../fixtures/text', import.meta.url));

/** The repository's bank configuration. */
export const CONFIG = fileURLToPath(new URL('../../../bank.json', import.meta.url));

/** The page sources. */
export const SRC = fileURLToPath(new URL('../../../src/', import.meta.url));

/** A fixed clock: 2026-12-11T12:00:00Z. */
export const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);

/**
 * Read a JSON file.
 *
 * @param {string} path The file.
 * @returns {Promise<any>} Its content.
 */
export async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

/** The expected stock.json of the fixture. */
export const EXPECTED = await readJson(
  fileURLToPath(new URL('../../fixtures/expected-stock.json', import.meta.url)),
);

/** The expected stock.json of the snapshot with empty slots and stacks. */
export const EXPECTED_SLOTS = await readJson(
  fileURLToPath(new URL('../../fixtures/expected-stock-slots.json', import.meta.url)),
);

/** The expected stock.json of the real snapshot. */
export const EXPECTED_REAL = await readJson(
  fileURLToPath(new URL('../../fixtures/expected-stock-real.json', import.meta.url)),
);

/** The expected stock.json of the snapshot whose items have a text. */
export const EXPECTED_TEXT = await readJson(
  fileURLToPath(new URL('../../fixtures/expected-stock-text.json', import.meta.url)),
);

/**
 * A new empty folder.
 *
 * @returns {Promise<string>} Its path.
 */
export function tempDir() {
  return mkdtemp(join(tmpdir(), 'vb-build-'));
}

/**
 * A fake `fetch` that answers from a fixture folder, as the network would.
 *
 * @param {string} dir The fixture folder.
 * @param {Array<{ url: string, init: any }>} calls Receives every call.
 * @returns {(url: string, init: any) => Promise<Response>} The fake.
 */
export function fixtureFetch(dir, calls) {
  return async (url, init) => {
    calls.push({ url, init });
    const file = fixtureFile(url);
    if (file !== null) {
      try {
        return new Response(await readFile(join(dir, file)), { status: 200 });
      } catch {
        // A missing fixture file answers 404, as below.
      }
    }
    return new Response('', { status: 404 });
  };
}

/**
 * Fakes for every outside dependency of a build, with the output captured.
 *
 * @param {object} [overrides] Dependencies to replace.
 * @returns {{ deps: any, out: string[], err: string[] }} The fakes and the captured lines.
 */
export function testDeps(overrides = {}) {
  /** @type {string[]} */
  const out = [];
  /** @type {string[]} */
  const err = [];
  const deps = {
    fetch: async () => {
      throw new Error('no network in tests');
    },
    sleep: async () => {},
    now: () => NOW,
    stdout: (/** @type {string} */ line) => out.push(line),
    stderr: (/** @type {string} */ line) => err.push(line),
    src: SRC,
    ...overrides,
  };
  return { deps, out, err };
}

/**
 * Options for a build of a snapshot.
 *
 * @param {string} dir A temporary folder for the output and the cache.
 * @param {object} [overrides] Options to replace.
 * @returns {any} The options.
 */
export function options(dir, overrides = {}) {
  return {
    inventory: FIXTURE_INVENTORY,
    config: CONFIG,
    fixtures: FIXTURE,
    out: join(dir, 'out'),
    cache: join(dir, 'cache'),
    ...overrides,
  };
}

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
 * @file Unit tests of the items' own text: which lines of a tooltip the build
 * keeps, what stands in for a missing language, and that the text costs no
 * request.
 */

import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { runBuild } from '../../../scripts/lib/build.mjs';
import { holdings, stockItem } from '../../../scripts/lib/stock.mjs';
import { tooltipText } from '../../../scripts/lib/text.mjs';
import {
  EXPECTED_TEXT,
  fixtureFetch,
  options,
  readJson,
  TEXT_FIXTURE,
  tempDir,
  testDeps,
} from './helpers.js';

/** The snapshot of the recorded tooltips. */
const INVENTORY = join(TEXT_FIXTURE, 'inventory.json');

describe('text', () => {
  /** @type {string} */
  let dir;

  before(async () => {
    dir = await tempDir();
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test('NC1 the recorded tooltips build into the expected text', async () => {
    const { deps } = testDeps();
    const out = join(dir, 'nc1');
    const result = await runBuild(
      options(dir, { fixtures: TEXT_FIXTURE, inventory: INVENTORY, out }),
      deps,
    );
    assert.deepEqual(result, { items: 8, requests: 26 });
    const stock = await readJson(join(out, 'data', 'stock.json'));
    assert.deepStrictEqual(stock, EXPECTED_TEXT);
    const hops = stock.items.find((/** @type {any} */ item) => item.id === 1274);
    assert.equal('text' in hops, false, 'no text, no key');
  });

  test('NC2 odd lines of a tooltip leave or are put in order', () => {
    /** @type {Array<[string, any, string[]]>} */
    const cases = [
      ['no lines', {}, []],
      ['lines that are no list', { lines: 'x', notes: 'y' }, []],
      [
        'entries without a text',
        { lines: [null, { k: 'sp' }, { t: 3 }, { t: 'A' }], notes: [4, 'B'] },
        ['A', 'B'],
      ],
      ['white space only', { lines: [{ t: ' \n ' }] }, []],
      [
        'a line break and runs of white space',
        { lines: [{ t: 'Use:  a\n- b', c: 'g' }] },
        ['Use: a', '- b'],
      ],
      ['the item level', { lines: [{ t: 'Gegenstandsstufe 22', c: 'y' }] }, []],
      ['the item level in English', { lines: [{ t: 'Item Level 22', c: 'y' }] }, []],
      [
        'a text that only starts like the item level',
        { lines: [{ t: 'Item Level 22 and up' }] },
        ['Item Level 22 and up'],
      ],
      ['the slot of a bag', { lines: [{ t: 'Bag', r: 'Bag' }], meta: { cls: 1 } }, []],
      ['the slot of a quiver', { lines: [{ t: 'Bag', r: 'Quiver' }], meta: { cls: 11 } }, []],
      [
        'the same line on gear',
        { lines: [{ t: 'Bag', r: 'Bag' }], meta: { cls: 4 } },
        ['Bag · Bag'],
      ],
      [
        'a set with its pieces and bonuses',
        {
          lines: [
            { k: 'set', t: 'Garb (0/5)', c: 'y' },
            { k: 'seti', t: 'Sash', c: 'gr' },
            { t: '(2) Set: +5', c: 'gr' },
          ],
        },
        [],
      ],
      [
        'an empty right-hand text',
        {
          lines: [
            { t: 'Two-Hand', r: '' },
            { t: 'Bag', r: ' ' },
          ],
          meta: { cls: 1 },
        },
        ['Two-Hand', 'Bag'],
      ],
      ['an empty left-hand text', { lines: [{ t: ' ', r: 'Cloth' }] }, ['Cloth']],
      ['a tale', { lines: [{ k: 'desc', t: 'A tale.', c: 'y' }] }, ['A tale.']],
      ['the sell price', { lines: [{ k: 'money', t: 'Sell Price:', m: 5 }] }, []],
    ];
    for (const [what, tooltip, text] of cases) {
      assert.deepEqual(tooltipText(tooltip), text, what);
    }
  });

  test('NC2 a missing language takes the text of the other', () => {
    const [held] = holdings([{ id: 1, name: 'Box', quality: 1, count: 1, where: { bags: 1 } }]);
    const tip = (/** @type {string[]} */ text) => ({
      name: 'Box',
      icon: null,
      type: 'other',
      vendor: null,
      text,
    });
    const textOf = (/** @type {any} */ pair) => stockItem(held, pair, new Set(), new Map()).text;
    assert.deepEqual(textOf({ en: tip(['a']), de: tip(['b']) }), { en: ['a'], de: ['b'] });
    assert.deepEqual(textOf({ en: tip(['a']), de: null }), { en: ['a'], de: ['a'] });
    assert.deepEqual(textOf({ en: null, de: tip(['b']) }), { en: ['b'], de: ['b'] });
    assert.deepEqual(textOf({ en: tip([]), de: tip(['b']) }), { en: ['b'], de: ['b'] });
    assert.equal(textOf({ en: tip([]), de: tip([]) }), undefined);
    assert.equal(textOf({ en: null, de: null }), undefined);
  });

  test('NC3 the text costs no request, cold or cached', async () => {
    /** @type {Array<{ url: string }>} */
    const calls = [];
    const { deps } = testDeps({ fetch: fixtureFetch(TEXT_FIXTURE, calls) });
    const cache = join(dir, 'nc3-cache');
    const build = async (/** @type {string} */ name) => {
      calls.length = 0;
      const out = join(dir, name);
      await runBuild(options(dir, { fixtures: null, inventory: INVENTORY, cache, out }), deps);
      assert.deepStrictEqual(await readJson(join(out, 'data', 'stock.json')), EXPECTED_TEXT);
      const count = (/** @type {string} */ part) =>
        calls.filter((call) => call.url.includes(part)).length;
      return [calls.length, ...['/houses?', '/items?', '/tooltip?', '/icons/56/'].map(count)];
    };
    assert.deepEqual(await build('nc3-1'), [26, 1, 1, 16, 8]);
    assert.deepEqual(await build('nc3-2'), [2, 1, 1, 0, 0]);
  });
});

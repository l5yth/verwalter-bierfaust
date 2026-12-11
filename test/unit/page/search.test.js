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
 * @file Unit tests of search, the matches and the rest, the type menu's
 * entries, stack tiles and the vault head's place line, on the acceptance
 * stock and on the stock with empty slots and stacks.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { STR } from '../../../src/js/i18n.js';
import {
  bagTiles,
  findItem,
  partition,
  placeLine,
  stackCounts,
  typeRows,
} from '../../../src/js/model.js';
import { matcher, norm, qualityIndex, queryWords, searchText } from '../../../src/js/search.js';
import { fixtureStock } from '../../helpers/dom.js';

const { items } = fixtureStock();

/** The stock a build of the snapshot with empty slots and stacks writes. */
const SLOTS = JSON.parse(
  readFileSync(new URL('../../fixtures/expected-stock-slots.json', import.meta.url), 'utf8'),
);

/** The bag order of the acceptance stock with no filter. */
const BAG = [11084, 249399, 2770, 286979, 6522, 248704, 2589, 2318, 1179, 774, 4238, 4632];

/**
 * The visitor's choices, defaults overridden.
 *
 * @param {object} [change] Choices to override.
 * @returns {any} The state.
 */
function state(change = {}) {
  return {
    lang: 'en',
    basis: 'auction',
    sort: 'value',
    view: 'bag',
    type: 'all',
    query: '',
    selected: null,
    sheet: false,
    showAll: false,
    ...change,
  };
}

/**
 * The matches and the rest for some choices, as item ids.
 *
 * @param {object} change Choices to override.
 * @param {any[]} [stock] The items; the acceptance stock by default.
 * @returns {{ matches: number[], rest: number[], filtering: boolean }} The split.
 */
function split(change, stock = items) {
  const s = state(change);
  const part = partition(stock, s, s.lang === 'de' ? 'de-DE' : 'en-GB');
  return {
    matches: part.matches.map((item) => item.id),
    rest: part.rest.map((item) => item.id),
    filtering: part.filtering,
  };
}

/**
 * The bag order without some ids.
 *
 * @param {number[]} ids Ids to leave out.
 * @returns {number[]} The rest of the bag, in order.
 */
function without(ids) {
  return BAG.filter((id) => !ids.includes(id));
}

test('RD3 text is compared without case or accents, with ß read as ss', () => {
  assert.equal(norm('Großer gleißender Splitter'), 'grosser gleissender splitter');
  assert.equal(norm('GEKRÄUSELTE Flechte'), 'gekrauselte flechte');
  assert.equal(norm('Fäulnisheilers'), 'faulnisheilers');
  assert.equal(norm('Soufflé'), 'souffle');
  assert.equal(norm(2589), '2589');
  assert.deepEqual(queryWords('  leinen   BEUTEL '), ['leinen', 'beutel']);
  assert.deepEqual(queryWords('   '), []);
});

test('RD3 the search text holds both names, type and quality in both languages and the id', () => {
  const shard = /** @type {any} */ (findItem(items, 11084));
  assert.equal(
    searchText(shard),
    'large glimmering shard grosser gleissender splitter enchanting verzauberkunst rare selten 11084',
  );
  const odd = { ...shard, type: 'relic', quality: 9 };
  assert.match(searchText(odd), / relic relic legendary legendar 11084$/);
  assert.equal(qualityIndex(9), 5);
  assert.equal(qualityIndex(-1), 0);
  assert.equal(STR.en.quality[qualityIndex(5)], 'Legendary');
});

test('RD3 search rows on the acceptance stock: every word must match', () => {
  /** @type {Array<[string, string, number[]]>} */
  const rows = [
    ['en', 'uncommon', [249399, 248704, 774, 4632]],
    ['de', 'Linen', [2589, 4238]],
    ['en', '  leinen   BEUTEL ', [4238]],
    ['en', 'gross', [11084]],
    ['en', 'GEKRÄUSELTE', [249399]],
    ['en', '2589', [2589]],
    ['en', 'selten', [11084, 286979]],
    ['en', 'krauter', [249399]],
    ['en', 'zzzz', []],
  ];
  for (const [lang, query, matches] of rows) {
    assert.deepEqual(
      split({ lang, query }),
      { matches, rest: without(matches), filtering: true },
      `${lang} ${JSON.stringify(query)}`,
    );
  }
});

test('RD3 without a filter every item matches, in bag order', () => {
  assert.deepEqual(split({}), { matches: BAG, rest: [], filtering: false });
  assert.deepEqual(split({ query: '   ' }), { matches: BAG, rest: [], filtering: false });
  assert.equal(matcher('')(items[0]), true);
});

test('RD4 a type greys the bag like the search and combines with it', () => {
  assert.deepEqual(split({ type: 'other' }), {
    matches: [248704, 4238, 4632],
    rest: without([248704, 4238, 4632]),
    filtering: true,
  });
  assert.deepEqual(split({ type: 'other', query: 'linen' }).matches, [4238]);
});

test('RD4 the type menu offers All and the types that hold items', () => {
  const two = items.filter((item) => item.type === 'cloth' || item.type === 'other');
  assert.deepEqual(
    typeRows(two, 'vendor').map((row) => [row.type, row.count, row.value]),
    [
      ['all', 4, 322],
      ['cloth', 1, 260],
      ['other', 3, 62],
    ],
  );
  assert.deepEqual(typeRows([], 'auction'), [{ type: 'all', count: 0, value: null }]);
});

test('RD6 one tile per stack, largest first, an item without stacks as one', () => {
  const tiles = bagTiles(partition(SLOTS.items, state(), 'en-GB').matches);
  assert.deepEqual(
    tiles.map((tile) => [tile.item.id, tile.count, tile.index]),
    [
      [11084, 3, 0],
      [249399, 4, 0],
      [2770, 20, 0],
      [2770, 20, 1],
      [2770, 11, 2],
      [286979, 1, 0],
      [6522, 13, 0],
      [248704, 1, 0],
      [2589, 10, 0],
      [2589, 5, 1],
      [2589, 5, 2],
      [2318, 9, 0],
      [1179, 10, 0],
      [774, 10, 0],
      [774, 1, 1],
      [4238, 1, 0],
      [4632, 1, 0],
    ],
  );
  assert.deepEqual(stackCounts(/** @type {any} */ (findItem(items, 2770))), [51]);
});

test('RD2 the vault head names a single place alone, several with their units', () => {
  const labels = STR.en.loc;
  const place = (/** @type {number} */ id) =>
    placeLine(/** @type {any} */ (findItem(items, id)), labels);
  assert.equal(place(2770), 'Bank');
  assert.equal(place(2318), 'On auction');
  assert.equal(place(774), 'Bank 10 · Bags 1');
  assert.equal(place(2589), 'Mail 15 · Void storage 5');
  const elsewhere = { ...items[0], where: { vault: 2 } };
  assert.equal(placeLine(/** @type {any} */ (elsewhere), labels), 'vault');
});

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
 * @file Unit tests of totals, type filter, search, sorting and places on
 * the acceptance stock.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { short } from '../../../src/js/format.js';
import { STR } from '../../../src/js/i18n.js';
import {
  findItem,
  nameOf,
  partition,
  placesOf,
  TYPES,
  totals,
  typeRows,
  unitPrice,
  value,
} from '../../../src/js/model.js';
import { fixtureStock } from '../../helpers/dom.js';

const { items } = fixtureStock();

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
    showAll: false,
    ...change,
  };
}

/**
 * Ids of the items that pass the filter for some choices, in order.
 *
 * @param {object} change Choices to override.
 * @returns {number[]} The ids in order.
 */
function ids(change) {
  const s = state(change);
  const locale = s.lang === 'de' ? 'de-DE' : 'en-GB';
  return partition(items, s, locale).matches.map((item) => item.id);
}

test('totals over the acceptance stock', () => {
  assert.deepEqual(totals(items), {
    items: 12,
    units: 125,
    auction: 59240,
    auctionPriced: 10,
    vendor: 1062,
    vendorPriced: 9,
  });
  assert.deepEqual(totals([]), {
    items: 0,
    units: 0,
    auction: 0,
    auctionPriced: 0,
    vendor: 0,
    vendorPriced: 0,
  });
});

test('D4 type entries with count and auction value', () => {
  const rows = typeRows(items, 'auction').map((r) => [
    r.type,
    r.count,
    short(r.value, ['g', 's', 'c'], 'n/a'),
  ]);
  assert.deepEqual(rows, [
    ['all', 12, '5g 92s'],
    ['cloth', 1, '6s'],
    ['leather', 1, '4s 5c'],
    ['herb', 1, '79s 92c'],
    ['ore', 1, '71s 40c'],
    ['gem', 1, '1s 76c'],
    ['ench', 1, '3g 39s'],
    ['meat', 1, '32s 50c'],
    ['cons', 1, '2s 10c'],
    ['gear', 1, '40s'],
    ['other', 3, '14s 92c'],
  ]);
  assert.deepEqual(
    typeRows([], 'vendor').map((r) => [r.type, r.count, r.value]),
    [['all', 0, null]],
  );
  assert.equal(TYPES.length, 11);
});

test('D2 default order is by auction value, unpriced last by name', () => {
  assert.deepEqual(
    ids({}),
    [11084, 249399, 2770, 286979, 6522, 248704, 2589, 2318, 1179, 774, 4238, 4632],
  );
});

test('D3 sorting by count, name, quality, vendor value and German name', () => {
  assert.deepEqual(
    ids({ sort: 'count' }),
    [2770, 2589, 6522, 774, 1179, 2318, 249399, 11084, 286979, 248704, 4238, 4632],
  );
  assert.deepEqual(
    ids({ sort: 'name' }),
    [2770, 6522, 249399, 1179, 11084, 2318, 4238, 2589, 774, 4632, 286979, 248704],
  );
  assert.deepEqual(
    ids({ sort: 'quality' }),
    [11084, 286979, 249399, 248704, 774, 4632, 2770, 6522, 2589, 2318, 1179, 4238],
  );
  assert.deepEqual(
    ids({ basis: 'vendor' }),
    [2589, 2770, 774, 2318, 249399, 4238, 6522, 1179, 11084, 4632, 286979, 248704],
  );
  assert.deepEqual(
    ids({ sort: 'name', lang: 'de' }),
    [6522, 1179, 249399, 11084, 286979, 2770, 2318, 4238, 2589, 774, 4632, 248704],
  );
});

test('D4 the Other filter leaves the three other items', () => {
  assert.deepEqual(ids({ type: 'other' }), [248704, 4238, 4632]);
});

test('D5 search ignores case, combines with the type and finds both languages', () => {
  assert.deepEqual(ids({ query: 'linen' }), [2589, 4238]);
  assert.deepEqual(ids({ query: 'LINEN' }), [2589, 4238]);
  assert.deepEqual(ids({ query: '  linen ' }), [2589, 4238]);
  assert.deepEqual(ids({ query: 'xyz' }), []);
  assert.deepEqual(ids({ query: 'linen', type: 'other' }), [4238]);
  assert.deepEqual(ids({ query: 'leinen', lang: 'de' }), [2589, 4238]);
  assert.deepEqual(ids({ query: 'leinen' }), [2589, 4238]);
});

test('D6 places in panel order, unknown places last by name', () => {
  const loc = STR.en.loc;
  const where = (/** @type {number} */ id) => placesOf(findItem(items, id), loc);
  assert.equal(where(2770), 'Bank 51');
  assert.equal(where(2589), 'Mail 15 · Void storage 5');
  assert.equal(where(774), 'Bank 10 · Bags 1');
  assert.equal(where(2318), 'On auction 9');
  const odd = { ...findItem(items, 2770), where: { zeta: 2, bank: 1, alpha: 3, mail: 0 } };
  assert.equal(placesOf(odd, loc), 'Bank 1 · alpha 3 · zeta 2');
  assert.equal(placesOf(findItem(items, 2589), STR.de.loc), 'Post 15 · Leerenlager 5');
});

test('names, prices and lookups', () => {
  const ore = findItem(items, 2770);
  assert.equal(nameOf(ore, 'en'), 'Copper Ore');
  assert.equal(nameOf(ore, 'de'), 'Kupfererz');
  assert.equal(unitPrice(ore, 'auction'), 140);
  assert.equal(unitPrice(ore, 'vendor'), 5);
  assert.equal(value(ore, 'auction'), 7140);
  assert.equal(value(findItem(items, 4632), 'vendor'), null);
  assert.equal(findItem(items, null), undefined);
  assert.equal(findItem(items, 1), undefined);
});

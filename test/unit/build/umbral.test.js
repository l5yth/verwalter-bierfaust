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
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { BuildError } from '../../../scripts/lib/errors.mjs';
import { holdings, stockItem } from '../../../scripts/lib/stock.mjs';
import {
  chooseSet,
  housesUrl,
  iconUrl,
  isoSeconds,
  itemsUrl,
  parseJson,
  readItems,
  readTooltip,
  tooltipUrl,
} from '../../../scripts/lib/umbral.mjs';
import { FIXTURE, readJson } from './helpers.js';

const URL_ = 'https://example.test/x';
const SCOPE = { region: 'eu', ruleset: 'rp' };
const unexpected = new BuildError(`${URL_}: unexpected answer`);

describe('URLs', () => {
  test('are those of the price feed and the icon server', () => {
    assert.equal(housesUrl('eu'), 'https://umbralmarket.com/api/forever/v1/houses?region=eu');
    assert.equal(
      itemsUrl('eu', 'D', 'horde'),
      'https://umbralmarket.com/api/forever/v1/items?region=eu&set=D&faction=horde',
    );
    assert.equal(
      tooltipUrl(2770, 'de'),
      'https://umbralmarket.com/api/forever/v1/item/2770/tooltip?loc=de',
    );
    assert.equal(
      iconUrl('eu', 'inv_ore_copper_01'),
      'https://render.worldofwarcraft.com/eu/icons/56/inv_ore_copper_01.jpg',
    );
  });
});

describe('answers', () => {
  test('C9h a body that is not a JSON object is an unexpected answer', () => {
    for (const body of ['{', '[]', 'null', '3']) {
      assert.throws(() => parseJson(URL_, Buffer.from(body)), unexpected);
    }
    assert.deepEqual(parseJson(URL_, Buffer.from('{"a":1}')), { a: 1 });
  });

  test('the first set of the ruleset gives the house of the faction', async () => {
    const houses = await readJson(join(FIXTURE, 'umbral', 'houses-eu.json'));
    assert.deepEqual(chooseSet(URL_, houses, SCOPE, 'horde'), { set: 'D', house: 120 });
  });

  test('C4 no set with the ruleset fails the build', () => {
    assert.throws(
      () => chooseSet(URL_, { sets: [{ set: 'A', ruleset: 'pvp', houses: {} }] }, SCOPE, 'horde'),
      new BuildError('no set with ruleset rp in region eu'),
    );
  });

  test('C9h a house list of the wrong shape is an unexpected answer', () => {
    assert.throws(() => chooseSet(URL_, {}, SCOPE, 'horde'), unexpected);
    assert.throws(
      () => chooseSet(URL_, { sets: [{ set: 'D', ruleset: 'rp', houses: {} }] }, SCOPE, 'horde'),
      unexpected,
    );
  });

  test('scan times are whole seconds', () => {
    assert.equal(isoSeconds(1796986800), '2026-12-11T11:00:00Z');
  });

  test('C9f rows are read through fields, in any column order', () => {
    const plain = {
      fields: ['id', 'bkey', 'mkt', 'name'],
      rows: [
        [1, '', 10, 'a'],
        [2, '', 20, 'b'],
      ],
      ts: 1796986800,
    };
    const turned = {
      fields: ['name', 'mkt', 'id', 'bkey'],
      rows: [
        ['a', 10, 1, ''],
        ['b', 20, 2, ''],
      ],
      ts: 1796986800,
    };
    assert.deepEqual(readItems(URL_, turned), readItems(URL_, plain));
    assert.deepEqual(
      [...readItems(URL_, plain).auction],
      [
        [1, 10],
        [2, 20],
      ],
    );
  });

  test('C9g a row with a non-empty bkey never sets an auction value', () => {
    const prices = readItems(URL_, {
      fields: ['id', 'bkey', 'mkt'],
      rows: [
        [5, '1:123', 9999],
        [5, '', 4000],
        [5, '', 1],
        [6, '2:7', 50],
        [7, null, 70],
        [8, '', null],
      ],
      ts: 0,
    });
    assert.equal(prices.auction.get(5), 4000);
    assert.equal(prices.auction.has(6), false);
    assert.equal(prices.auction.get(7), 70);
    assert.equal(prices.auction.has(8), false);
  });

  test('C9h an item list of the wrong shape is an unexpected answer', () => {
    assert.throws(() => readItems(URL_, { fields: ['id'], rows: [], ts: 0 }), unexpected);
    assert.throws(() => readItems(URL_, { fields: ['id', 'bkey', 'mkt'], rows: [] }), unexpected);
    assert.throws(
      () => readItems(URL_, { fields: ['id', 'bkey', 'mkt'], rows: ['x'], ts: 0 }),
      unexpected,
    );
  });

  test('a tooltip gives name, icon, type and vendor price', async () => {
    const tip = readTooltip(URL_, await readJson(join(FIXTURE, 'umbral', 'tooltip-2770-en.json')));
    assert.deepEqual(tip, {
      name: 'Copper Ore',
      icon: 'inv_ore_copper_01',
      type: 'ore',
      vendor: 5,
      text: [],
    });
  });

  test('a tooltip without meta, lines or a usable icon', () => {
    assert.deepEqual(readTooltip(URL_, { name: 'X', icon: '../evil' }), {
      name: 'X',
      icon: null,
      type: 'other',
      vendor: null,
      text: [],
    });
    assert.deepEqual(
      readTooltip(URL_, {
        name: 'F',
        icon: 'inv_misc_fish_1',
        meta: { cls: 7, sub: 11 },
        lines: [],
      }),
      { name: 'F', icon: 'inv_misc_fish_1', type: 'meat', vendor: null, text: [] },
    );
  });

  test('C9h a tooltip without a name is an unexpected answer', () => {
    assert.throws(() => readTooltip(URL_, { icon: 'x' }), unexpected);
  });
});

describe('stock', () => {
  test('bound entries, equipped units and empty entries leave; the rest sorts by id', () => {
    const held = holdings([
      { id: 9, name: 'b', quality: 1, count: 2, where: { bags: 2 } },
      { id: 3, name: 'h', quality: 1, count: 1, bound: true, where: { bags: 1 } },
      { id: 4, name: 'e', quality: 1, count: 1, where: { equipped: 1 } },
      { id: 5, name: 'p', quality: 1, count: 2, where: { bank: 1, equipped: 1 } },
      { id: 6, name: 'n', quality: 1, count: 3 },
    ]);
    assert.deepEqual(
      held.map((h) => [h.item.id, h.count, h.where]),
      [
        [5, 1, { bank: 1 }],
        [6, 3, {}],
        [9, 2, { bags: 2 }],
      ],
    );
  });

  test('an item without tooltips keeps its lagerbuch name and has no prices but auction', () => {
    const [held] = holdings([{ id: 1, name: 'Box', quality: 1, count: 1, where: { bags: 1 } }]);
    assert.deepEqual(stockItem(held, { en: null, de: null }, new Set(), new Map([[1, 7]])), {
      id: 1,
      name: { en: 'Box', de: 'Box' },
      quality: 1,
      type: 'other',
      count: 1,
      where: { bags: 1 },
      icon: null,
      auction: 7,
      vendor: null,
    });
  });
});

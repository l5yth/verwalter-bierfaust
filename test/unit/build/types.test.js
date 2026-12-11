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
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { typeOf } from '../../../scripts/lib/types.mjs';
import { readJson } from './helpers.js';

/** The cases of the type rules: class, subclass, icon, type. */
const TABLE = [
  [7, 5, 'inv_fabric_linen_01', 'cloth'],
  [7, 6, 'inv_misc_leatherscrap_03', 'leather'],
  [7, 9, 'inv_misc_herb_08', 'herb'],
  [7, 7, 'inv_ore_copper_01', 'ore'],
  [3, 0, 'inv_jewelcrafting_gem_01', 'gem'],
  [7, 4, 'inv_misc_gem_01', 'gem'],
  [7, 11, 'inv_misc_gem_emerald_03', 'gem'],
  [7, 11, 'inv_misc_bone_08', 'other'],
  [7, 12, 'inv_enchant_duststrange', 'ench'],
  [7, 8, 'inv_misc_food_12', 'meat'],
  [0, 5, 'inv_misc_monsterhead_01', 'meat'],
  [7, 11, 'inv_misc_fish_14', 'meat'],
  [12, 0, 'inv_misc_fish_14', 'other'],
  [0, 5, 'inv_misc_food_11', 'cons'],
  [0, 8, 'inv_crate_07', 'other'],
  [2, 14, 'inv_pick_01', 'gear'],
  [4, 1, 'inv_gauntlets_22', 'gear'],
  [1, 0, 'inv_misc_bag_09', 'other'],
  [15, 0, 'inv_misc_rune_01', 'other'],
];

test('C8 every row of the type table', () => {
  for (const [cls, sub, icon, type] of TABLE) {
    assert.equal(
      typeOf(/** @type {number} */ (cls), /** @type {number} */ (sub), String(icon)),
      type,
      `${cls}/${sub} ${icon}`,
    );
  }
});

test('C8 an item without tooltip data is other', () => {
  assert.equal(typeOf(undefined, undefined, undefined), 'other');
  assert.equal(typeOf(null, null, null), 'other');
  assert.equal(typeOf(7, 11, null), 'other');
});

test('C8 every item of the design sample gets the design type', async () => {
  const cases = await readJson(
    fileURLToPath(new URL('../../fixtures/design-types.json', import.meta.url)),
  );
  assert.equal(cases.length, 122);
  for (const c of cases) {
    assert.equal(typeOf(c.cls, c.sub, c.icon), c.type, `${c.id} ${c.name}`);
  }
});

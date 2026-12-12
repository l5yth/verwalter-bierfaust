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
 * The stock: what the banker can hand out, and one `stock.json` item per
 * entry.
 *
 * @module build/stock
 */

/**
 * @typedef {import('./input.mjs').InventoryItem} InventoryItem
 * @typedef {import('./umbral.mjs').Tooltip} Tooltip
 */

/**
 * A banker's item entry that is in stock.
 *
 * @typedef {object} Holding
 * @property {InventoryItem} item The lagerbuch entry.
 * @property {number} count Units in stock: all units but the equipped ones.
 * @property {Record<string, number>} where Units per place, without `equipped`.
 * @property {Record<string, number[]>} [stacks] Units of each stack per place,
 *   without `equipped`; absent when the snapshot has none for the entry.
 */

/**
 * The tooltips of one item.
 *
 * @typedef {object} TooltipPair
 * @property {Tooltip | null} en The English tooltip, or `null` when Umbral has none.
 * @property {Tooltip | null} de The German tooltip, or `null` when Umbral has none.
 */

/**
 * One item of `stock.json`.
 *
 * @typedef {object} StockItem
 * @property {number} id Item id.
 * @property {{ en: string, de: string }} name Names per language.
 * @property {number} quality Quality.
 * @property {string} type Type key, one of the ten types.
 * @property {number} count Units in stock.
 * @property {Record<string, number>} where Units per place.
 * @property {Record<string, number[]>} [stacks] Units of each stack per place;
 *   absent when the snapshot has none for the item.
 * @property {string | null} icon `icons/<icon>.jpg`, or `null`.
 * @property {number | null} auction Market value per unit in copper, or `null`.
 * @property {number | null} vendor Sell price per unit in copper, or `null`.
 * @property {ItemText} [text] The item's own text; absent when Umbral has none.
 */

/**
 * The lines of an item's tooltip per language, as in `6 Slot Bag`.
 *
 * @typedef {object} ItemText
 * @property {string[]} en The English lines, never empty.
 * @property {string[]} de The German lines, never empty.
 */

/**
 * The entries in stock, sorted by id: bound entries and equipped units are
 * left out, and an entry with no unit left goes: none of them can be
 * handed out.
 *
 * @param {InventoryItem[]} items The banker's item entries.
 * @returns {Holding[]} The entries in stock.
 */
export function holdings(items) {
  /** @type {Holding[]} */
  const held = [];
  for (const item of items) {
    if (item.bound === true) {
      continue;
    }
    const { equipped = 0, ...where } = item.where ?? {};
    const count = item.count - equipped;
    if (count > 0) {
      /** @type {Holding} */
      const holding = { item, count, where };
      if (item.stacks !== undefined && item.stacks !== null) {
        // Worn units are not stock, so neither are their stacks.
        holding.stacks = Object.fromEntries(
          Object.entries(item.stacks).filter(([place]) => place !== 'equipped'),
        );
      }
      held.push(holding);
    }
  }
  return held.sort((a, b) => a.item.id - b.item.id);
}

/**
 * The text of an item. A language without lines takes the other's: a member
 * reads `6 Slot Quiver` on the German page rather than nothing.
 *
 * @param {TooltipPair} tips The item's tooltips.
 * @returns {ItemText | null} The text, or `null` without lines in either language.
 */
function textOf(tips) {
  const en = tips.en?.text ?? [];
  const de = tips.de?.text ?? [];
  if (en.length === 0 && de.length === 0) {
    return null;
  }
  return { en: en.length === 0 ? de : en, de: de.length === 0 ? en : de };
}

/**
 * One `stock.json` item. Names fall back to the lagerbuch name; type, icon and
 * vendor price come from the English tooltip.
 *
 * @param {Holding} holding The entry in stock.
 * @param {TooltipPair} tips Its tooltips.
 * @param {Set<string>} icons Names of the icons the site holds.
 * @param {Map<number, number>} auction Market values by item id.
 * @returns {StockItem} The item.
 */
export function stockItem({ item, count, where, stacks }, tips, icons, auction) {
  const icon = tips.en?.icon ?? null;
  const text = textOf(tips);
  return {
    id: item.id,
    name: { en: tips.en?.name ?? item.name, de: tips.de?.name ?? item.name },
    quality: item.quality,
    type: tips.en?.type ?? 'other',
    count,
    where,
    ...(stacks === undefined ? {} : { stacks }),
    icon: icon !== null && icons.has(icon) ? `icons/${icon}.jpg` : null,
    auction: auction.get(item.id) ?? null,
    vendor: tips.en?.vendor ?? null,
    ...(text === null ? {} : { text }),
  };
}

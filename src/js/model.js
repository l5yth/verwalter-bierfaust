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
 * The stock as the page reads it from `data/stock.json`, and the pure
 * functions over it: totals, the type filter, the search's matches and
 * rest, stack tiles and sorting.
 *
 * @module model
 */

import { times } from './format.js';
import { matcher, queryWords } from './search.js';

/**
 * Names of an item.
 *
 * @typedef {object} Names
 * @property {string} en English name.
 * @property {string} de German name.
 */

/**
 * The item's own text: the lines of its tooltip in the game, as in
 * `6 Slot Bag`.
 *
 * @typedef {object} ItemText
 * @property {string[]} en English lines.
 * @property {string[]} de German lines.
 */

/**
 * One stock item.
 *
 * @typedef {object} Item
 * @property {number} id Item id.
 * @property {Names} name Names.
 * @property {number} quality Quality, 0 for poor upwards.
 * @property {string} type Type key, one of the ten types.
 * @property {number} count Units in stock.
 * @property {Record<string, number>} where Units per location.
 * @property {Record<string, number[]>} [stacks] Units of each stack per
 *   location; absent when the snapshot does not record stacks.
 * @property {string | null} icon Path of the icon, or `null`.
 * @property {number | null} auction Auction price each in copper, or `null`.
 * @property {number | null} vendor Vendor price each in copper, or `null`.
 * @property {ItemText} [text] The item's own text; absent when there is none.
 */

/**
 * Where the auction prices come from.
 *
 * @typedef {object} Prices
 * @property {string} region Region, such as `eu`.
 * @property {string} ruleset Ruleset, such as `rp`.
 * @property {string} set Umbral Market set letter.
 * @property {string} faction Faction of the house, such as `horde`.
 * @property {number} house Umbral Market house id.
 * @property {string} scan Time of the price scan.
 */

/**
 * The contents of `data/stock.json`.
 *
 * @typedef {object} Stock
 * @property {number} format Format version, 1.
 * @property {string} banker The banker's name.
 * @property {string} realm The banker's realm.
 * @property {string} guild The guild's name.
 * @property {string} faction The banker's faction.
 * @property {string} city Where the banker stands.
 * @property {string} snapshot Time of the lagerbuch snapshot.
 * @property {number | null} coin The banker's money in copper, or `null`.
 * @property {number} [emptySlots] Empty slots of the banker's bags and bank;
 *   absent when the snapshot does not count them.
 * @property {Prices} prices Where the auction prices come from.
 * @property {Item[]} items The stock, by id.
 */

/**
 * What the visitor has chosen.
 *
 * @typedef {object} State
 * @property {string} lang `en` or `de`.
 * @property {string} basis `auction` or `vendor`.
 * @property {string} sort `value`, `count`, `name` or `quality`.
 * @property {string} view `bag` or `list`.
 * @property {string} type A type key, or `all`.
 * @property {string} query The search text.
 * @property {number | null} selected Id of the pinned item, or `null`. The
 *   vault head names it; in the narrow layout its sheet is open.
 * @property {boolean} showAll Whether the list shows every row.
 */

/**
 * Totals over the whole stock.
 *
 * @typedef {object} Totals
 * @property {number} items Items in stock.
 * @property {number} units Units in stock.
 * @property {number} auction Auction value of the priced items.
 * @property {number} auctionPriced Items with an auction price.
 * @property {number} vendor Vendor value of the priced items.
 * @property {number} vendorPriced Items with a vendor price.
 */

/**
 * One entry of the type filter.
 *
 * @typedef {object} TypeRow
 * @property {string} type Type key, or `all`.
 * @property {number} count Items of the type.
 * @property {number | null} value Their value, or `null` when none is priced.
 */

/**
 * The bag's items split by the filter.
 *
 * @typedef {object} Partition
 * @property {Item[]} matches Items that pass the type and the search, in order.
 * @property {Item[]} rest Items that do not, in the same order.
 * @property {boolean} filtering Whether a filter is on: a word typed or a type chosen.
 */

/**
 * One tile of the bag: a stack, or the whole item when its stacks are unknown.
 *
 * @typedef {object} Tile
 * @property {Item} item The item.
 * @property {number} count Units on the tile.
 * @property {number} index Place among the item's tiles, 0 first.
 */

/** Type keys in filter order, `all` first. */
export const TYPES = [
  'all',
  'cloth',
  'leather',
  'herb',
  'ore',
  'gem',
  'ench',
  'meat',
  'cons',
  'gear',
  'other',
];

/** Locations in the order the item panel names them; any other follows by name. */
export const PLACES = ['bank', 'bags', 'mail', 'auctions', 'void'];

/** Rows of the list before Show all. */
export const LIST_LIMIT = 25;

/**
 * An item's name in a language.
 *
 * @param {Item} item The item.
 * @param {string} lang `en` or `de`.
 * @returns {string} The name.
 */
export function nameOf(item, lang) {
  return lang === 'de' ? item.name.de : item.name.en;
}

/**
 * An item's own text in a language.
 *
 * @param {Item} item The item.
 * @param {string} lang `en` or `de`.
 * @returns {string[]} The lines, empty for an item without a text.
 */
export function textOf(item, lang) {
  return (lang === 'de' ? item.text?.de : item.text?.en) ?? [];
}

/**
 * An item's price each on a basis.
 *
 * @param {Item} item The item.
 * @param {string} basis `auction` or `vendor`.
 * @returns {number | null} The price in copper, or `null`.
 */
export function unitPrice(item, basis) {
  return basis === 'vendor' ? item.vendor : item.auction;
}

/**
 * An item's value in stock on a basis: price each times count.
 *
 * @param {Item} item The item.
 * @param {string} basis `auction` or `vendor`.
 * @returns {number | null} The value in copper, or `null` without a price.
 */
export function value(item, basis) {
  return times(unitPrice(item, basis), item.count);
}

/**
 * Totals over the whole stock, whatever the filter; items without a price
 * stay out of the sums.
 *
 * @param {Item[]} items The stock.
 * @returns {Totals} The totals.
 */
export function totals(items) {
  const sums = {
    items: items.length,
    units: 0,
    auction: 0,
    auctionPriced: 0,
    vendor: 0,
    vendorPriced: 0,
  };
  for (const item of items) {
    sums.units += item.count;
    if (item.auction !== null) {
      sums.auction += item.auction * item.count;
      sums.auctionPriced += 1;
    }
    if (item.vendor !== null) {
      sums.vendor += item.vendor * item.count;
      sums.vendorPriced += 1;
    }
  }
  return sums;
}

/**
 * The entries of the type filter: `all`, then each type that holds at least
 * one item, each with its count and its value on the basis. A type with
 * nothing in it is not offered, as choosing it could only grey every tile.
 *
 * @param {Item[]} items The stock.
 * @param {string} basis `auction` or `vendor`.
 * @returns {TypeRow[]} The entries in filter order.
 */
export function typeRows(items, basis) {
  return TYPES.flatMap((type) => {
    const members = type === 'all' ? items : items.filter((item) => item.type === type);
    if (type !== 'all' && members.length === 0) {
      return [];
    }
    const values = members.map((item) => value(item, basis)).filter((v) => v !== null);
    const sum = values.length === 0 ? null : values.reduce((a, b) => a + b, 0);
    return [{ type, count: members.length, value: sum }];
  });
}

/**
 * Order items for a sort key: value highest first with unpriced
 * items last; count and quality highest first; ties fall back to value, then
 * to the name in the page language.
 *
 * @param {string} sort `value`, `count`, `name` or `quality`.
 * @param {string} basis `auction` or `vendor`.
 * @param {string} lang `en` or `de`.
 * @param {string} locale Locale of the name order.
 * @returns {(a: Item, b: Item) => number} The comparator.
 */
export function comparator(sort, basis, lang, locale) {
  const collator = new Intl.Collator(locale);
  /** @type {(a: Item, b: Item) => number} */
  const byName = (a, b) => collator.compare(nameOf(a, lang), nameOf(b, lang));
  /** @type {(a: Item, b: Item) => number} */
  const byValue = (a, b) => {
    const x = value(a, basis);
    const y = value(b, basis);
    if (x === null || y === null) {
      if (x === y) {
        return byName(a, b);
      }
      return x === null ? 1 : -1;
    }
    return y - x || byName(a, b);
  };
  if (sort === 'name') {
    return byName;
  }
  if (sort === 'count') {
    return (a, b) => b.count - a.count || byValue(a, b);
  }
  if (sort === 'quality') {
    return (a, b) => b.quality - a.quality || byValue(a, b);
  }
  return byValue;
}

/**
 * The bag's items split into those that pass the filter and the rest, each
 * group in the chosen order. The bag shows both, the rest greyed behind the
 * matches, so a member never loses sight of the whole stock; the list shows
 * the matches only.
 *
 * @param {Item[]} items The stock.
 * @param {State} state The visitor's choices.
 * @param {string} locale Locale of the name order.
 * @returns {Partition} The matches, the rest, and whether a filter is on.
 */
export function partition(items, state, locale) {
  const passes = matcher(state.query);
  const order = [...items].sort(comparator(state.sort, state.basis, state.lang, locale));
  /** @type {Item[]} */
  const matches = [];
  /** @type {Item[]} */
  const rest = [];
  for (const item of order) {
    if ((state.type === 'all' || item.type === state.type) && passes(item)) {
      matches.push(item);
    } else {
      rest.push(item);
    }
  }
  const filtering = state.type !== 'all' || queryWords(state.query).length > 0;
  return { matches, rest, filtering };
}

/**
 * The units of an item's stacks, largest first; the whole count as one stack
 * when the snapshot does not record stacks.
 *
 * @param {Item} item The item.
 * @returns {number[]} Units per stack.
 */
export function stackCounts(item) {
  if (item.stacks === undefined) {
    return [item.count];
  }
  return Object.values(item.stacks)
    .flat()
    .sort((a, b) => b - a);
}

/**
 * The bag's tiles for items in order: one per stack, an item's tiles
 * together at its place.
 *
 * @param {Item[]} items The items in bag order.
 * @returns {Tile[]} The tiles.
 */
export function bagTiles(items) {
  return items.flatMap((item) => stackCounts(item).map((count, index) => ({ item, count, index })));
}

/**
 * Where an item lies, as the vault head names it: the location alone when
 * there is one, as in `Bank`, else each location with its units, as in
 * `Bank 10 · Bags 1`.
 *
 * @param {Item} item The item.
 * @param {Record<string, string>} labels Location labels by key.
 * @returns {string} The locations.
 */
export function placeLine(item, labels) {
  const keys = Object.keys(item.where).filter((key) => item.where[key] > 0);
  if (keys.length === 1) {
    return labels[keys[0]] ?? keys[0];
  }
  return placesOf(item, labels);
}

/**
 * Where an item lies, as in `Bank 10 · Bags 1`: known locations in panel
 * order, then any other location under its own name.
 *
 * @param {Item} item The item.
 * @param {Record<string, string>} labels Location labels by key.
 * @returns {string} The locations with their counts.
 */
export function placesOf(item, labels) {
  const keys = Object.keys(item.where).filter((key) => item.where[key] > 0);
  const known = PLACES.filter((key) => keys.includes(key));
  const rest = keys.filter((key) => !PLACES.includes(key)).sort();
  return [...known, ...rest].map((key) => `${labels[key] ?? key} ${item.where[key]}`).join(' · ');
}

/**
 * The item with an id.
 *
 * @param {Item[]} items The stock.
 * @param {number | null} id The id, or `null`.
 * @returns {Item | undefined} The item, if there is one.
 */
export function findItem(items, id) {
  return id === null ? undefined : items.find((item) => item.id === id);
}

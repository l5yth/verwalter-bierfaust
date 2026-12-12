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
 * Umbral Market API v1 and Blizzard's icon server: the URLs the build asks
 * and the parts of the answers it reads.
 *
 * @module build/umbral
 */

import { BuildError } from './errors.mjs';
import { tooltipText } from './text.mjs';
import { typeOf } from './types.mjs';

/**
 * The bank configuration fields this module needs.
 *
 * @typedef {object} PriceScope
 * @property {string} region Region of the auction houses.
 * @property {string} ruleset Ruleset whose house prices the stock.
 */

/**
 * The auction house chosen for the banker.
 *
 * @typedef {object} PriceSet
 * @property {string} set Letter of the set, such as `D`.
 * @property {number} house Auction house id of the banker's faction in that set.
 */

/**
 * Market values of one auction house scan.
 *
 * @typedef {object} Prices
 * @property {string} scan Time of the scan, ISO 8601 in whole seconds.
 * @property {Map<number, number>} auction Market value in copper per item id, from plain rows only.
 */

/**
 * What the build takes from an item tooltip.
 *
 * @typedef {object} Tooltip
 * @property {string} name Item name in the tooltip's language.
 * @property {string | null} icon Icon name, or `null` without a usable one.
 * @property {string} type Type key, one of the ten types.
 * @property {number | null} vendor Sell price in copper, or `null` without one.
 * @property {string[]} text The item's own text, one entry per line; empty without one.
 */

/** Base URL of the Umbral Market API. */
export const API = 'https://umbralmarket.com/api/forever/v1';

/** Icon names the build accepts; anything else counts as no icon. */
export const ICON_NAME = /^[A-Za-z0-9_-]+$/;

/**
 * URL of the auction house list of a region.
 *
 * @param {string} region Region, such as `eu`.
 * @returns {string} The URL.
 */
export function housesUrl(region) {
  return `${API}/houses?region=${encodeURIComponent(region)}`;
}

/**
 * URL of the item prices of one auction house.
 *
 * @param {string} region Region.
 * @param {string} set Set letter.
 * @param {string} faction Faction, lower case.
 * @returns {string} The URL.
 */
export function itemsUrl(region, set, faction) {
  return `${API}/items?region=${encodeURIComponent(region)}&set=${encodeURIComponent(set)}&faction=${encodeURIComponent(faction)}`;
}

/**
 * URL of an item tooltip in one language.
 *
 * @param {number} id Item id.
 * @param {string} loc Language, `en` or `de`.
 * @returns {string} The URL.
 */
export function tooltipUrl(id, loc) {
  return `${API}/item/${id}/tooltip?loc=${encodeURIComponent(loc)}`;
}

/**
 * URL of a 56 x 56 icon on Blizzard's icon server.
 *
 * @param {string} region Region.
 * @param {string} icon Icon name.
 * @returns {string} The URL.
 */
export function iconUrl(region, icon) {
  return `https://render.worldofwarcraft.com/${encodeURIComponent(region)}/icons/56/${icon}.jpg`;
}

/**
 * The error for an answer of the wrong shape.
 *
 * @param {string} url Where the answer came from.
 * @returns {BuildError} The error.
 */
export function unexpected(url) {
  return new BuildError(`${url}: unexpected answer`);
}

/**
 * Parse a JSON object answer.
 *
 * @param {string} url Where the answer came from.
 * @param {Buffer} body The answer.
 * @returns {any} The parsed object.
 * @throws {BuildError} When the body is not a JSON object.
 */
export function parseJson(url, body) {
  let value;
  try {
    value = JSON.parse(body.toString('utf8'));
  } catch {
    throw unexpected(url);
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw unexpected(url);
  }
  return value;
}

/**
 * Pick the auction house: the first set with the configured ruleset, and in
 * it the house of the banker's faction.
 *
 * @param {string} url Where the house list came from.
 * @param {any} houses The parsed house list.
 * @param {PriceScope} scope Region and ruleset.
 * @param {string} faction The banker's faction, lower case.
 * @returns {PriceSet} The set and house.
 * @throws {BuildError} When no set has the ruleset, or the list has the wrong shape.
 */
export function chooseSet(url, houses, scope, faction) {
  if (!Array.isArray(houses.sets)) {
    throw unexpected(url);
  }
  /** @type {any} */
  const found = houses.sets.find((/** @type {any} */ s) => s?.ruleset === scope.ruleset);
  if (found === undefined) {
    throw new BuildError(`no set with ruleset ${scope.ruleset} in region ${scope.region}`);
  }
  const house = found.houses?.[faction];
  if (typeof found.set !== 'string' || typeof house !== 'number') {
    throw unexpected(url);
  }
  return { set: found.set, house };
}

/**
 * A Unix time as ISO 8601 in whole seconds.
 *
 * @param {number} seconds Seconds since 1970.
 * @returns {string} Such as `2026-12-11T11:00:00Z`.
 */
export function isoSeconds(seconds) {
  return new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Read the market values of an `/items` answer through its `fields` list.
 * Rows with a non-empty `bkey` are variants and never set a value; of the
 * plain rows of an id, the first with a number wins.
 *
 * @param {string} url Where the answer came from.
 * @param {any} data The parsed answer.
 * @returns {Prices} The scan time and market values.
 * @throws {BuildError} When the answer has the wrong shape.
 */
export function readItems(url, data) {
  const { fields, rows, ts } = data;
  if (!Array.isArray(fields) || !Array.isArray(rows) || typeof ts !== 'number') {
    throw unexpected(url);
  }
  const idAt = fields.indexOf('id');
  const bkeyAt = fields.indexOf('bkey');
  const mktAt = fields.indexOf('mkt');
  if (idAt < 0 || bkeyAt < 0 || mktAt < 0) {
    throw unexpected(url);
  }
  /** @type {Map<number, number>} */
  const auction = new Map();
  for (const row of rows) {
    if (!Array.isArray(row)) {
      throw unexpected(url);
    }
    const id = row[idAt];
    const bkey = row[bkeyAt];
    const mkt = row[mktAt];
    const plain = bkey === '' || bkey === null || bkey === undefined;
    if (plain && typeof id === 'number' && typeof mkt === 'number' && !auction.has(id)) {
      auction.set(id, mkt);
    }
  }
  return { scan: isoSeconds(ts), auction };
}

/**
 * Read a tooltip: name, icon, type, vendor price and text.
 *
 * @param {string} url Where the answer came from.
 * @param {any} data The parsed answer.
 * @returns {Tooltip} What the build uses.
 * @throws {BuildError} When the tooltip has no name.
 */
export function readTooltip(url, data) {
  if (typeof data.name !== 'string') {
    throw unexpected(url);
  }
  const rawIcon = typeof data.icon === 'string' ? data.icon : null;
  const meta = data.meta ?? {};
  /** @type {any[]} */
  const lines = Array.isArray(data.lines) ? data.lines : [];
  const money = lines.find((line) => line?.k === 'money' && typeof line.m === 'number');
  return {
    name: data.name,
    icon: rawIcon !== null && ICON_NAME.test(rawIcon) ? rawIcon : null,
    type: typeOf(meta.cls, meta.sub, rawIcon),
    vendor: money === undefined ? null : money.m,
    text: tooltipText(data),
  };
}

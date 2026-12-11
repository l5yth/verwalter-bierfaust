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
 * Search over the stock. An item matches when every word of the query occurs
 * in its search text: both names, the type and the quality in both languages,
 * and the item id. Text and query are compared without case or accents, with
 * `ß` read as `ss`, so a member finds an item in either language whichever
 * language the page shows.
 *
 * @module search
 */

import { STR } from './i18n.js';

/**
 * @typedef {import('./model.js').Item} Item
 */

/** Combining marks that canonical decomposition splits off accented letters. */
const MARKS = /[̀-ͯ]/g;

/** The highest quality with a label of its own; any higher reads as it. */
const TOP_QUALITY = 5;

/**
 * Index of a quality's label: qualities above legendary read as legendary.
 *
 * @param {number} quality Quality, 0 for poor upwards.
 * @returns {number} Index into a quality label list.
 */
export function qualityIndex(quality) {
  return Math.max(0, Math.min(quality, TOP_QUALITY));
}

/**
 * Text as search compares it: lower case, accents stripped, `ß` as `ss`.
 *
 * @param {string | number} text The text.
 * @returns {string} The normalised text.
 */
export function norm(text) {
  return String(text).toLowerCase().normalize('NFD').replace(MARKS, '').replace(/ß/g, 'ss');
}

/**
 * The normalised search text of an item.
 *
 * @param {Item} item The item.
 * @returns {string} Both names, type and quality in both languages, and the id.
 */
export function searchText(item) {
  const quality = qualityIndex(item.quality);
  return norm(
    [
      item.name.en,
      item.name.de,
      STR.en.cats[item.type] ?? item.type,
      STR.de.cats[item.type] ?? item.type,
      STR.en.quality[quality],
      STR.de.quality[quality],
      item.id,
    ].join(' '),
  );
}

/**
 * The words of a query, normalised; white space of any length splits them.
 *
 * @param {string} query The search text as typed.
 * @returns {string[]} The words, none empty.
 */
export function queryWords(query) {
  return norm(query).split(/\s+/).filter(Boolean);
}

/**
 * A test for items: every word must occur in the item's search text. No word
 * matches every item.
 *
 * @param {string} query The search text as typed.
 * @returns {(item: Item) => boolean} The test.
 */
export function matcher(query) {
  const words = queryWords(query);
  return (item) => {
    const text = searchText(item);
    return words.every((word) => text.includes(word));
  };
}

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
 * Money and time formats of the page (SPEC K5, K6). Amounts are copper;
 * `null` stands for an item without a price.
 *
 * @module format
 */

/** Copper in one gold. */
export const GOLD = 10000;

/** Copper in one silver. */
export const SILVER = 100;

/**
 * An amount split into its printed parts. A part left out is an empty string.
 *
 * @typedef {object} MoneyParts
 * @property {string} g Gold, such as `5g`.
 * @property {string} s Silver, such as `92s`.
 * @property {string} c Copper, such as `40c`.
 * @property {string} na The text for no price.
 */

/**
 * Split copper into gold, silver and copper.
 *
 * @param {number} copper Amount in copper.
 * @returns {number[]} Gold, silver and copper.
 */
export function split(copper) {
  return [Math.floor(copper / GOLD), Math.floor((copper % GOLD) / SILVER), copper % SILVER];
}

/**
 * The printed parts of an amount in the long form: every unit that is not
 * zero, and copper alone for zero.
 *
 * @param {number | null} copper Amount in copper, or `null` for no price.
 * @param {string[]} units Unit letters for gold, silver and copper.
 * @param {string} na Text for no price.
 * @returns {MoneyParts} The parts.
 */
export function parts(copper, units, na) {
  if (copper === null) {
    return { g: '', s: '', c: '', na };
  }
  const [g, s, c] = split(copper);
  return {
    g: g ? `${g}${units[0]}` : '',
    s: s ? `${s}${units[1]}` : '',
    c: c || (!g && !s) ? `${c}${units[2]}` : '',
    na: '',
  };
}

/**
 * The long form, as in `5g 92s 40c`, `40s` or `0c`.
 *
 * @param {number | null} copper Amount in copper, or `null` for no price.
 * @param {string[]} units Unit letters for gold, silver and copper.
 * @param {string} na Text for no price.
 * @returns {string} The amount.
 */
export function full(copper, units, na) {
  const p = parts(copper, units, na);
  return [p.g, p.s, p.c, p.na].filter((part) => part !== '').join(' ');
}

/**
 * The short form of captions and type totals: the two highest units, as in
 * `3g 39s`, `79s 92c` or `40s`.
 *
 * @param {number | null} copper Amount in copper, or `null` for no price.
 * @param {string[]} units Unit letters for gold, silver and copper.
 * @param {string} na Text for no price.
 * @returns {string} The amount.
 */
export function short(copper, units, na) {
  if (copper === null) {
    return na;
  }
  const [g, s, c] = split(copper);
  if (g) {
    return s ? `${g}${units[0]} ${s}${units[1]}` : `${g}${units[0]}`;
  }
  if (s) {
    return c ? `${s}${units[1]} ${c}${units[2]}` : `${s}${units[1]}`;
  }
  return `${c}${units[2]}`;
}

/**
 * The value of a count at a price each.
 *
 * @param {number | null} each Price each in copper, or `null`.
 * @param {number} count How many.
 * @returns {number | null} The total, or `null` when there is no price.
 */
export function times(each, count) {
  return each === null ? null : each * count;
}

/**
 * A date and time as the page prints it: `11 Dec 2026, 11:31` in English,
 * `11. Dez. 2026, 11:31` in German, with the zone name appended on request.
 *
 * @param {string} iso An ISO 8601 time.
 * @param {string} locale `en-GB` or `de-DE`.
 * @param {boolean} zone Whether to name the time zone, as in `12:00 CET`.
 * @param {string} [timeZone] IANA time zone; the visitor's when left out.
 * @returns {string} The formatted time.
 */
export function formatTime(iso, locale, zone, timeZone) {
  /** @type {Intl.DateTimeFormatOptions} */
  const options = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  };
  if (zone) {
    options.timeZoneName = 'short';
  }
  return new Intl.DateTimeFormat(locale, options).format(new Date(iso));
}

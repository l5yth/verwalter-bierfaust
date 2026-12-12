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
 * The item's own text: the lines of its tooltip as the game shows them, less
 * what the page shows elsewhere or leaves out.
 *
 * @module build/text
 */

/**
 * Kinds of tooltip lines that are no text for the page: the sell price, which
 * has a place of its own, rules and spacers, and an item set's name and
 * pieces, which Umbral Market knows only in part.
 */
const NO_TEXT = new Set(['money', 'hr', 'sp', 'set', 'seti']);

/** Colour key of the lines on a set's bonuses, grey as no piece is worn. */
const GREY = 'gr';

/** Item classes of containers: bags, and quivers and ammo pouches. */
const CONTAINERS = new Set([1, 11]);

/**
 * The line that names the item level. Tooltips of gear have it, those of bags
 * and trade goods do not, so the page shows it for none.
 */
const ITEM_LEVEL = /^(?:Item Level|Gegenstandsstufe) \d+$/;

/**
 * The text of one tooltip line, or `null` for a line the page leaves out. A
 * container's line with a right-hand text names its slot, `Bag` and `Bag`;
 * the line after it says the same with the size, `6 Slot Bag`.
 *
 * @param {any} line The line: `t` text, `r` right-hand text, `c` colour, `k` kind.
 * @param {boolean} container Whether the item is a bag, a quiver or an ammo pouch.
 * @returns {string | null} The text, as in `Hands · Cloth`.
 */
function lineText(line, container) {
  if (typeof line?.t !== 'string' || NO_TEXT.has(line.k) || line.c === GREY) {
    return null;
  }
  const sides = [line.t, line.r].filter((side) => typeof side === 'string' && side.trim() !== '');
  if (ITEM_LEVEL.test(line.t) || (container && sides.length === 2)) {
    return null;
  }
  return sides.join(' · ');
}

/**
 * The text of a tooltip, one entry per line: the lines the page shows, then
 * the notes that mark estimated values. A line break inside a line starts a
 * new one, as in the list of what a crate takes.
 *
 * @param {any} tooltip The parsed tooltip; parts of the wrong shape count as missing.
 * @returns {string[]} The lines, none empty, white space collapsed.
 */
export function tooltipText(tooltip) {
  /** @type {any[]} */
  const lines = Array.isArray(tooltip.lines) ? tooltip.lines : [];
  /** @type {any[]} */
  const notes = Array.isArray(tooltip.notes) ? tooltip.notes : [];
  const container = CONTAINERS.has(tooltip.meta?.cls);
  return [...lines.map((line) => lineText(line, container)), ...notes]
    .filter((text) => typeof text === 'string')
    .flatMap((text) => text.split('\n'))
    .map((text) => text.replace(/\s+/g, ' ').trim())
    .filter((text) => text !== '');
}

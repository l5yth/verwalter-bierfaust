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
 * The tooltip of the bag's tiles in the wide layout: the item's names in
 * both languages, its quality, type and stock, its own text, and both
 * values. One box serves every tile; it sits above the hovered or focused
 * tile, below it when there is no room above, always inside the window, and
 * never catches the pointer. It lives outside the tiles, so a greyed tile's
 * tooltip keeps full strength. It is placed through the CSSOM, which the
 * page's Content Security Policy allows where inline style is refused.
 *
 * @module tooltip
 */

import { byId, el, qualityClass } from './dom.js';
import { full } from './format.js';
import { strings } from './i18n.js';
import { nameOf, textOf, unitPrice, value } from './model.js';
import { qualityIndex } from './search.js';
import { eachPart } from './vault.js';

/**
 * @typedef {import('./i18n.js').Strings} Strings
 * @typedef {import('./model.js').Item} Item
 */

/**
 * The window as the tooltip needs it.
 *
 * @typedef {object} Viewport
 * @property {number} width Width in CSS pixels, without a scrollbar.
 * @property {number} height Height in CSS pixels.
 * @property {number} x Horizontal scroll.
 * @property {number} y Vertical scroll.
 * @property {boolean} wide Whether the wide layout is shown.
 */

/**
 * A box on the screen, in window coordinates.
 *
 * @typedef {object} Rect
 * @property {number} left Left edge.
 * @property {number} top Top edge.
 * @property {number} right Right edge.
 * @property {number} bottom Bottom edge.
 * @property {number} width Width.
 * @property {number} height Height.
 */

/**
 * Where the tooltip goes, in page coordinates.
 *
 * @typedef {object} Placement
 * @property {number} left Left edge.
 * @property {number} top Top edge.
 * @property {boolean} below Whether it goes below the tile for want of room above.
 */

/**
 * The tooltip of the page.
 *
 * @typedef {object} Tooltip
 * @property {(anchor: HTMLElement, item: Item) => void} show Show it for a tile.
 * @property {() => void} hide Hide it.
 */

/** Space between the tile and the tooltip, in CSS pixels. */
const GAP = 8;

/** Space the tooltip keeps from the window's edges, in CSS pixels. */
const EDGE = 8;

/**
 * Where the tooltip goes: centred above the tile, below it when it would
 * leave the window at the top, and moved sideways to stay inside it. A long
 * text can fit on neither side: it then takes the side with more room and
 * moves over the tile as far as it must, its first line always in sight.
 *
 * @param {{ width: number, height: number }} box The tooltip's size.
 * @param {Rect} anchor The tile.
 * @param {Viewport} view The window.
 * @returns {Placement} The placement.
 */
export function placeTip(box, anchor, view) {
  const above = anchor.top - GAP - box.height;
  const under = anchor.bottom + GAP;
  const lowest = view.height - EDGE - box.height;
  const below = above < EDGE && (under <= lowest || view.height - anchor.bottom > anchor.top);
  const top = Math.max(EDGE, Math.min(below ? under : above, lowest));
  const centred = anchor.left + anchor.width / 2 - box.width / 2;
  const left = Math.max(EDGE, Math.min(centred, view.width - EDGE - box.width));
  return { left: left + view.x, top: top + view.y, below };
}

/**
 * One value line: the label, then the total and the price each.
 *
 * @param {Document} doc The document.
 * @param {string} label `Auction` or `Vendor`.
 * @param {Item} item The item.
 * @param {string} basis `auction` or `vendor`.
 * @param {Strings} s The texts.
 * @param {boolean} first Whether a rule separates it from the lines above.
 * @returns {HTMLElement} The line.
 */
function priceLine(doc, label, item, basis, s, first) {
  const row = el(doc, 'span', first ? 'tip-row first' : 'tip-row');
  const total = full(value(item, basis), s.units, s.na);
  row.append(
    el(doc, 'span', 'tip-label', label),
    el(doc, 'span', 'tip-value', `${total}${eachPart(unitPrice(item, basis), item.count, s)}`),
  );
  return row;
}

/**
 * Fill the tooltip with an item: its name in the page language in its
 * quality colour, its name in the other language when that differs, its
 * quality, type and stock, its own text line by line, then both values. The
 * whole item, also on a stack tile.
 *
 * @param {Document} doc The document.
 * @param {HTMLElement} tip The tooltip.
 * @param {Item} item The item.
 * @param {string} lang `en` or `de`.
 * @returns {void}
 */
export function fillTip(doc, tip, item, lang) {
  const s = strings(lang);
  const name = nameOf(item, lang);
  const other = nameOf(item, lang === 'de' ? 'en' : 'de');
  const meta = [
    s.quality[qualityIndex(item.quality)],
    s.cats[item.type] ?? item.type,
    s.inStock(item.count),
  ].join(' · ');
  tip.replaceChildren(
    el(doc, 'strong', `tip-name ${qualityClass(item.quality)}`, name),
    ...(other === name ? [] : [el(doc, 'span', 'tip-alt', other)]),
    el(doc, 'span', 'tip-meta', meta),
    ...textOf(item, lang).map((line) => el(doc, 'span', 'tip-line', line)),
    priceLine(doc, s.ah, item, 'auction', s, true),
    priceLine(doc, s.vendor, item, 'vendor', s, false),
  );
}

/**
 * The page's tooltip, bound to its box `#tip`.
 *
 * @param {Document} doc The document.
 * @param {() => Viewport} viewport The window as it is now.
 * @param {() => string} lang The page language as it is now.
 * @returns {Tooltip} The tooltip.
 */
export function tooltip(doc, viewport, lang) {
  const tip = byId(doc, 'tip');
  /** @type {HTMLElement | null} */
  let anchored = null;
  return {
    show(anchor, item) {
      const view = viewport();
      if (!view.wide) {
        return;
      }
      fillTip(doc, tip, item, lang());
      // Measured unseen first: its size decides where it goes.
      tip.style.visibility = 'hidden';
      tip.hidden = false;
      const place = placeTip(
        { width: tip.offsetWidth, height: tip.offsetHeight },
        anchor.getBoundingClientRect(),
        view,
      );
      tip.style.left = `${place.left}px`;
      tip.style.top = `${place.top}px`;
      tip.classList.toggle('below', place.below);
      tip.style.visibility = '';
      anchored?.removeAttribute('aria-describedby');
      anchor.setAttribute('aria-describedby', 'tip');
      anchored = anchor;
    },
    hide() {
      tip.hidden = true;
      anchored?.removeAttribute('aria-describedby');
      anchored = null;
    },
  };
}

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
 * The building blocks the page's renderers share: element lookup and
 * creation, money in coloured parts, item pictures and outbound links. Nodes
 * are built with the DOM API alone, so the page needs neither inline script
 * nor inline style under its Content Security Policy.
 *
 * @module dom
 */

import { parts } from './format.js';
import { glyphPaths } from './glyphs.js';
import { qualityIndex } from './search.js';

/**
 * @typedef {import('./i18n.js').Strings} Strings
 * @typedef {import('./model.js').Item} Item
 * @typedef {import('./model.js').Prices} Prices
 */

/** Namespace of SVG elements. */
const SVG = 'http://www.w3.org/2000/svg';

/** Umbral Market, the source of the prices; items link to its pages. */
const UMBRAL = 'https://umbralmarket.com/forever';

/**
 * The element with an id. The page's markup holds every id the renderers ask
 * for, so a missing one is a broken page.
 *
 * @param {Document} doc The document.
 * @param {string} id The id.
 * @returns {HTMLElement} The element.
 */
export function byId(doc, id) {
  const found = doc.getElementById(id);
  if (found === null) {
    throw new Error(`#${id} is missing`);
  }
  return found;
}

/**
 * A new element with a class and a text.
 *
 * @param {Document} doc The document.
 * @param {string} tag Tag name.
 * @param {string} [cls] Class names.
 * @param {string} [text] Text content.
 * @returns {HTMLElement} The element.
 */
export function el(doc, tag, cls, text) {
  const node = doc.createElement(tag);
  if (cls) {
    node.setAttribute('class', cls);
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/**
 * Set the text of the element with an id. An unchanged text is left alone,
 * so a live region is not announced again on every render.
 *
 * @param {Document} doc The document.
 * @param {string} id The id.
 * @param {string} text The text.
 * @returns {void}
 */
export function setText(doc, id, text) {
  const node = byId(doc, id);
  if (node.textContent !== text) {
    node.textContent = text;
  }
}

/**
 * Mark the buttons of a switch: `<group>-<value>` is pressed for the chosen
 * value only.
 *
 * @param {Document} doc The document.
 * @param {string} group Id prefix of the switch.
 * @param {string[]} values The values of its buttons.
 * @param {string} chosen The chosen value.
 * @returns {void}
 */
export function press(doc, group, values, chosen) {
  for (const v of values) {
    byId(doc, `${group}-${v}`).setAttribute('aria-pressed', String(v === chosen));
  }
}

/**
 * Fill an element with an amount in the long form, one coloured part per
 * unit, as in `5g 92s 40c`.
 *
 * @param {Document} doc The document.
 * @param {HTMLElement} target The element to fill.
 * @param {number | null} copper Amount in copper, or `null` for no price.
 * @param {Strings} s The texts.
 * @returns {void}
 */
export function money(doc, target, copper, s) {
  const p = parts(copper, s.units, s.na);
  /** @type {(HTMLElement | string)[]} */
  const nodes = [];
  for (const key of /** @type {('g' | 's' | 'c' | 'na')[]} */ (['g', 's', 'c', 'na'])) {
    if (p[key] !== '') {
      if (nodes.length > 0) {
        nodes.push(' ');
      }
      nodes.push(el(doc, 'span', `m-${key}`, p[key]));
    }
  }
  target.replaceChildren(...nodes);
}

/**
 * The CSS class of a quality: `q0` to `q5`, where 5 stands for 5 and up.
 *
 * @param {number} quality Item quality.
 * @returns {string} The class.
 */
export function qualityClass(quality) {
  return `q${qualityIndex(quality)}`;
}

/**
 * The drawn stand-in for an icon: the glyph of the item's type.
 *
 * @param {Document} doc The document.
 * @param {string} type Type key.
 * @returns {SVGSVGElement} The glyph.
 */
export function glyph(doc, type) {
  const [area, lines] = glyphPaths(type);
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'glyph');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [d, cls] of [
    [area, 'glyph-area'],
    [lines, 'glyph-line'],
  ]) {
    const path = doc.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', cls);
    svg.append(path);
  }
  return svg;
}

/**
 * The framed picture of an item: its icon, or its glyph when it has none or
 * the icon does not load.
 *
 * @param {Document} doc The document.
 * @param {Item} item The item.
 * @param {string} cls Class of the frame, such as `slot`, `mini` or `pslot`.
 * @returns {HTMLElement} The frame.
 */
export function picture(doc, item, cls) {
  const frame = el(doc, 'span', cls);
  if (item.icon) {
    const img = el(doc, 'img', 'icon');
    img.setAttribute('src', item.icon);
    img.setAttribute('alt', '');
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
    img.addEventListener('error', () => img.replaceWith(glyph(doc, item.type)));
    frame.append(img);
  } else {
    frame.append(glyph(doc, item.type));
  }
  return frame;
}

/**
 * Make a link open in a new tab and tell the target nothing.
 *
 * @param {HTMLElement} link The link.
 * @param {string} href Its address.
 * @returns {void}
 */
export function outbound(link, href) {
  link.setAttribute('href', href);
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener noreferrer');
}

/**
 * The Umbral Market page of an item, in German for the German page, opened on
 * the auction house the page's prices come from. Without the house in the
 * address the site shows a first visitor its own default, whose prices are
 * another faction's and ruleset's.
 *
 * @param {number} id Item id.
 * @param {string} lang `en` or `de`.
 * @param {Prices} prices Where the page's auction prices come from.
 * @returns {string} The address.
 */
export function umbralUrl(id, lang, { region, set, faction }) {
  const house = new URLSearchParams({ region, set, faction });
  return `${UMBRAL}/${lang === 'de' ? 'de/' : ''}item/${id}?${house}`;
}

/**
 * The Wowhead page of an item, in German for the German page.
 *
 * @param {number} id Item id.
 * @param {string} lang `en` or `de`.
 * @returns {string} The address.
 */
export function wowheadUrl(id, lang) {
  return `https://www.wowhead.com/forever/${lang === 'de' ? 'de/' : ''}item=${id}`;
}

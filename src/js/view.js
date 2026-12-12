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
 * Rendering of the page from the stock and the visitor's choices: the
 * header and the four tiles, the type chips and the item sheet of the narrow
 * layout, and the footer; the vault itself is the `vault` module's. Nodes are
 * built with the DOM API alone, so the page needs neither inline script nor
 * inline style under its Content Security Policy.
 *
 * @module view
 */

import {
  byId,
  el,
  money,
  outbound,
  picture,
  press,
  qualityClass,
  setText,
  umbralUrl,
  wowheadUrl,
} from './dom.js';
import { formatTime, short } from './format.js';
import { strings } from './i18n.js';
import { findItem, nameOf, placesOf, textOf, totals, typeRows, value } from './model.js';
import { freeText, renderVault, subLine } from './vault.js';

/**
 * @typedef {import('./i18n.js').Strings} Strings
 * @typedef {import('./model.js').Item} Item
 * @typedef {import('./model.js').State} State
 * @typedef {import('./model.js').Stock} Stock
 * @typedef {import('./model.js').TypeRow} TypeRow
 */

/**
 * What the rendered controls call back when the visitor uses them.
 *
 * @typedef {object} Handlers
 * @property {(id: number) => void} pick Pin the item with an id, or release it when pinned.
 * @property {(type: string) => void} type Choose a type key, or `all`.
 * @property {(anchor: HTMLElement, item: Item) => void} [tip] Show the tooltip of a tile.
 * @property {() => void} [untip] Hide the tooltip.
 */

/** The command line tool that writes the snapshot, as the footer names it. */
const TOOL = 'lagerbuch';

/** Where the tool's source is. */
const TOOL_URL = 'https://github.com/l5yth/lagerbuch';

/** Elements whose text is a fixed label, with the key of that label. */
const LABELS = {
  'vault-heading': 'frame',
  'basis-label': 'valueBy',
  'basis-auction': 'ah',
  'basis-vendor': 'vendor',
  'view-bag-label': 'bag',
  'view-list-label': 'list',
  'show-all': 'showAll',
  'pin-count-label': 'count',
  'pin-auction-label': 'ah',
  'pin-vendor-label': 'vendor',
  'panel-count-label': 'count',
  'panel-where-label': 'where',
  'panel-price-label': 'price',
  'panel-each-label': 'each',
  'panel-total-label': 'total',
  'panel-auction-label': 'ah',
  'panel-vendor-label': 'vendor',
  'panel-wowhead-label': 'wowhead',
  'panel-umbral-label': 'umbralOpen',
  'panel-close-label': 'close',
  'compact-eyebrow': 'eyebrowShort',
  'compact-auction-label': 'stAh',
  'compact-coin-label': 'stCoin',
  'umbral-link': 'umbral',
  'repo-link': 'repo',
};

/** Elements whose accessible name is a fixed label, with the key of that label. */
const NAMES = {
  langs: 'language',
  totals: 'totals',
  'basis-group': 'valueBy',
  'view-group': 'view',
  chips: 'filter',
  search: 'searchAria',
  'search-clear': 'clear',
  'type-select': 'types',
  'sort-select': 'sort',
  'pin-wowhead': 'wowhead',
  'pin-umbral': 'umbralOpen',
  'pin-release': 'release',
  panel: 'item',
};

/**
 * A label of the texts by key.
 *
 * @param {Strings} s The texts.
 * @param {string} key Key of a text that is a plain string.
 * @returns {string} The text.
 */
function label(s, key) {
  return String(/** @type {Record<string, unknown>} */ (s)[key]);
}

/**
 * Render the header, the narrow header's figures and the four summary tiles.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @returns {void}
 */
function renderHead(doc, stock, state, s) {
  const faction = s.factions[stock.faction.toLowerCase()] ?? stock.faction;
  const ruleset = s.rulesets[stock.prices.ruleset] ?? stock.prices.ruleset;
  setText(doc, 'eyebrow', s.eyebrow(faction, ruleset));
  setText(doc, 'title', stock.guild);
  setText(doc, 'deposit', s.kept(stock.banker, stock.city));
  byId(doc, 'banner').setAttribute('alt', s.banner);
  byId(doc, 'crest').setAttribute('aria-label', s.crest(stock.guild));
  press(doc, 'lang', ['en', 'de'], state.lang);

  const t = totals(stock.items);
  money(doc, byId(doc, 'compact-auction'), t.auction, s);
  money(doc, byId(doc, 'compact-coin'), stock.coin, s);

  const stockValue = byId(doc, 'sum-stock-value');
  stockValue.replaceChildren(`${t.items} `, el(doc, 'span', 'sum-unit', s.itemsWord(t.items)));
  setText(doc, 'sum-stock-label', s.stStock);
  const free = freeText(stock, s);
  setText(doc, 'sum-stock-note', [s.unitsLine(t.units), free].filter(Boolean).join(' · '));
  setText(doc, 'sum-auction-label', s.stAh);
  money(doc, byId(doc, 'sum-auction-value'), t.auction, s);
  setText(doc, 'sum-auction-note', s.priced(t.auctionPriced, t.items));
  setText(doc, 'sum-vendor-label', s.stVendor);
  money(doc, byId(doc, 'sum-vendor-value'), t.vendor, s);
  setText(doc, 'sum-vendor-note', s.priced(t.vendorPriced, t.items));
  setText(doc, 'sum-coin-label', s.stCoin);
  money(doc, byId(doc, 'sum-coin-value'), stock.coin, s);
  setText(doc, 'sum-coin-note', s.coinNote);
  byId(doc, 'sum-auction').classList.toggle('active', state.basis === 'auction');
  byId(doc, 'sum-vendor').classList.toggle('active', state.basis === 'vendor');
}

/**
 * One type chip of the narrow layout.
 *
 * @param {Document} doc The document.
 * @param {TypeRow} row The entry.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Handlers} on What the chip calls when chosen.
 * @returns {HTMLElement} The button.
 */
function typeChip(doc, row, state, s, on) {
  const button = el(doc, 'button', 'type');
  button.setAttribute('type', 'button');
  button.dataset.type = row.type;
  button.dataset.key = `chips:${row.type}`;
  button.setAttribute('aria-pressed', String(state.type === row.type));
  button.append(
    el(doc, 'span', 'type-label', s.cats[row.type]),
    el(doc, 'span', 'type-count', String(row.count)),
    el(
      doc,
      'span',
      row.value === null ? 'type-value none' : 'type-value',
      short(row.value, s.units, s.na),
    ),
  );
  button.addEventListener('click', () => on.type(row.type));
  return button;
}

/**
 * Render the type chips of the narrow layout: All and the types that hold
 * items.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Handlers} on What the chips call when chosen.
 * @returns {void}
 */
function renderChips(doc, stock, state, s, on) {
  byId(doc, 'chips').replaceChildren(
    ...typeRows(stock.items, state.basis).map((row) => typeChip(doc, row, state, s, on)),
  );
}

/**
 * Fill one price row of the item sheet.
 *
 * @param {Document} doc The document.
 * @param {string} basis `auction` or `vendor`.
 * @param {Item} item The item.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @returns {void}
 */
function priceRow(doc, basis, item, state, s) {
  const each = basis === 'vendor' ? item.vendor : item.auction;
  money(doc, byId(doc, `panel-${basis}-each`), each, s);
  money(doc, byId(doc, `panel-${basis}-total`), value(item, basis), s);
  byId(doc, `panel-${basis}`).dataset.chosen = String(state.basis === basis);
}

/**
 * Render the item sheet of the narrow layout: open while an item is pinned,
 * with its own text, count, place and prices. A long text makes it scroll; it
 * opens at its top, with the name and Close in sight, whatever the last item
 * was scrolled to. The wide layout never shows it; the vault head names the
 * pinned item there.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @returns {void}
 */
function renderPanel(doc, stock, state, s) {
  const item = findItem(stock.items, state.selected);
  const panel = byId(doc, 'panel');
  panel.classList.toggle('open', item !== undefined);
  byId(doc, 'panel-body').hidden = item === undefined;
  if (item === undefined) {
    delete panel.dataset.shows;
    return;
  }
  byId(doc, 'panel-picture').replaceChildren(
    picture(doc, item, `pslot ${qualityClass(item.quality)}`),
  );
  const name = byId(doc, 'panel-name');
  name.textContent = nameOf(item, state.lang);
  name.setAttribute('class', qualityClass(item.quality));
  const umbral = umbralUrl(item.id, state.lang, stock.prices);
  outbound(name, umbral);
  setText(doc, 'panel-sub', subLine(item, state.lang, s));
  const text = byId(doc, 'panel-text');
  const lines = textOf(item, state.lang);
  text.hidden = lines.length === 0;
  text.replaceChildren(...lines.map((line) => el(doc, 'p', '', line)));
  setText(doc, 'panel-count', String(item.count));
  setText(doc, 'panel-where', placesOf(item, s.loc));
  priceRow(doc, 'auction', item, state, s);
  priceRow(doc, 'vendor', item, state, s);
  outbound(byId(doc, 'panel-wowhead'), wowheadUrl(item.id, state.lang));
  outbound(byId(doc, 'panel-umbral'), umbral);
  if (panel.dataset.shows !== String(item.id)) {
    panel.dataset.shows = String(item.id);
    panel.scrollTop = 0;
  }
}

/**
 * Fill the footer's line on vendor prices and counts; the tool's name in it
 * links to its source. An unchanged line is left alone, so a render does not
 * take the focus off the link.
 *
 * @param {Document} doc The document.
 * @param {string} text The line, which names the tool once.
 * @returns {void}
 */
function sourceLine(doc, text) {
  const line = byId(doc, 'footer-sources');
  if (line.textContent === text) {
    return;
  }
  const [before, after] = text.split(TOOL);
  const link = el(doc, 'a', '', TOOL);
  outbound(link, TOOL_URL);
  line.replaceChildren(before, link, after);
}

/**
 * Render the footer's source lines.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {Strings} s The texts.
 * @returns {void}
 */
function renderFooter(doc, stock, s) {
  const p = stock.prices;
  const faction = s.factions[p.faction.toLowerCase()] ?? p.faction;
  const ruleset = s.rulesets[p.ruleset] ?? p.ruleset;
  const scan = formatTime(p.scan, s.locale, true);
  setText(doc, 'footer-prices-text', s.srcAh(faction, p.region.toUpperCase(), ruleset, scan));
  sourceLine(doc, s.srcVendor(formatTime(stock.snapshot, s.locale, false)));
}

/**
 * Render the whole page for the visitor's choices.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Handlers} on What tiles, rows and type chips call when chosen.
 * @param {boolean} [wide] Whether the wide layout is shown; it is when left out.
 * @returns {void}
 */
export function render(doc, stock, state, on, wide = true) {
  const s = strings(state.lang);
  doc.documentElement.lang = state.lang;
  doc.title = s.title(stock.guild);
  for (const [id, key] of Object.entries(LABELS)) {
    setText(doc, id, label(s, key));
  }
  for (const [id, key] of Object.entries(NAMES)) {
    byId(doc, id).setAttribute('aria-label', label(s, key));
  }
  renderHead(doc, stock, state, s);
  renderVault(doc, stock, state, s, on, wide);
  renderChips(doc, stock, state, s, on);
  renderPanel(doc, stock, state, s);
  renderFooter(doc, stock, s);
}

/**
 * Find an element by its focus key among the children of its box: tiles,
 * chips and list rows are each a direct child of the box their key names.
 *
 * @param {Element} box The box.
 * @param {string} key The focus key.
 * @returns {HTMLElement | undefined} The element, if there is one.
 */
function findKey(box, key) {
  return /** @type {HTMLElement[]} */ (Array.from(box.children)).find(
    (child) => child.dataset?.key === key,
  );
}

/**
 * The focus key of the focused element, when a render rebuilds it.
 *
 * @param {Document} doc The document.
 * @returns {string | null} The key, or `null` when focus is elsewhere.
 */
export function focusKey(doc) {
  const active = /** @type {HTMLElement | null} */ (doc.activeElement);
  return active?.dataset?.key ?? null;
}

/**
 * Focus the rebuilt element with a focus key, if it still exists.
 *
 * @param {Document} doc The document.
 * @param {string | null} key The key from {@link focusKey}.
 * @returns {void}
 */
export function refocus(doc, key) {
  if (key === null) {
    return;
  }
  const box = byId(doc, key.slice(0, key.indexOf(':')));
  findKey(box, key)?.focus();
}

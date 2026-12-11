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
 * Rendering of the page from the stock and the visitor's choices (SPEC K4,
 * K5, K6). Nodes are built with the DOM API alone, so the page needs neither
 * inline script nor inline style under its Content Security Policy (SPEC K9).
 *
 * @module view
 */

import { formatTime, full, parts, short } from './format.js';
import { glyphPaths } from './glyphs.js';
import { strings } from './i18n.js';
import {
  findItem,
  LIST_LIMIT,
  nameOf,
  placesOf,
  shownItems,
  totals,
  typeRows,
  value,
} from './model.js';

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
 * @property {(id: number) => void} pick Choose the item with an id.
 * @property {(type: string) => void} type Choose a type key, or `all`.
 */

/** Namespace of SVG elements. */
const SVG = 'http://www.w3.org/2000/svg';

/** Umbral Market, the source of the prices (SPEC K5). */
export const UMBRAL = 'https://umbralmarket.com/forever';

/** Elements whose text is a fixed label, with the key of that label. */
const LABELS = {
  'vault-heading': 'frame',
  'basis-label': 'valueBy',
  'sort-label': 'sort',
  'basis-auction': 'ah',
  'basis-vendor': 'vendor',
  'sort-value': 'sValue',
  'sort-count': 'sCount',
  'sort-name': 'sName',
  'sort-quality': 'sQuality',
  'view-bag-label': 'bag',
  'view-list-label': 'list',
  'show-all': 'showAll',
  'panel-hint': 'pickOne',
  'panel-count-label': 'count',
  'panel-where-label': 'where',
  'panel-id-label': 'item',
  'panel-price-label': 'price',
  'panel-each-label': 'each',
  'panel-total-label': 'total',
  'panel-auction-label': 'ah',
  'panel-vendor-label': 'vendor',
  'panel-wowhead-label': 'wowhead',
  'panel-close-label': 'close',
  'compact-eyebrow': 'eyebrowShort',
  'compact-auction-label': 'stAh',
  'compact-coin-label': 'stCoin',
  'umbral-link': 'umbral',
};

/** Elements whose accessible name is a fixed label, with the key of that label. */
const NAMES = {
  langs: 'language',
  totals: 'totals',
  'basis-group': 'valueBy',
  'sort-group': 'sort',
  'view-group': 'view',
  types: 'filter',
  chips: 'filter',
  search: 'search',
  panel: 'item',
};

/**
 * The element with an id. The page's markup holds every id this module asks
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
  return `q${Math.max(0, Math.min(quality, 5))}`;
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
 * @param {string} cls Class of the frame: `slot`, `mini` or `pslot`.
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
 * A link that opens in a new tab and tells the target nothing (SPEC K9).
 *
 * @param {HTMLElement} link The link.
 * @param {string} href Its address.
 * @returns {void}
 */
function outbound(link, href) {
  link.setAttribute('href', href);
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener noreferrer');
}

/**
 * Set the text of the element with an id.
 *
 * @param {Document} doc The document.
 * @param {string} id The id.
 * @param {string} text The text.
 * @returns {void}
 */
function setText(doc, id, text) {
  byId(doc, id).textContent = text;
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
function press(doc, group, values, chosen) {
  for (const v of values) {
    byId(doc, `${group}-${v}`).setAttribute('aria-pressed', String(v === chosen));
  }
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
  setText(doc, 'sum-stock-note', s.unitsLine(t.units));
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
 * Render the vault's controls: snapshot time, search box and switches.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @returns {void}
 */
function renderControls(doc, stock, state, s) {
  setText(doc, 'snapshot', s.snapshot(formatTime(stock.snapshot, s.locale, false)));
  byId(doc, 'search').setAttribute('placeholder', s.search);
  press(doc, 'basis', ['auction', 'vendor'], state.basis);
  press(doc, 'sort', ['value', 'count', 'name', 'quality'], state.sort);
  press(doc, 'view', ['bag', 'list'], state.view);
}

/**
 * One entry of the type filter.
 *
 * @param {Document} doc The document.
 * @param {string} box Id of the container, used in the focus key.
 * @param {TypeRow} row The entry.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Handlers} on What the entry calls when chosen.
 * @returns {HTMLElement} The button.
 */
function typeButton(doc, box, row, state, s, on) {
  const button = el(doc, 'button', 'type');
  button.setAttribute('type', 'button');
  button.dataset.type = row.type;
  button.dataset.key = `${box}:${row.type}`;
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
 * Render the type column of the wide layout and the chips of the narrow one.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Handlers} on What the entries call when chosen.
 * @returns {void}
 */
function renderTypes(doc, stock, state, s, on) {
  const rows = typeRows(stock.items, state.basis);
  const head = el(doc, 'div', 'types-head');
  head.append(
    el(doc, 'span', '', s.types),
    el(doc, 'span', '', state.basis === 'vendor' ? s.vendor : s.ah),
  );
  byId(doc, 'types').replaceChildren(
    head,
    ...rows.map((row) => typeButton(doc, 'types', row, state, s, on)),
  );
  byId(doc, 'chips').replaceChildren(
    ...rows.map((row) => typeButton(doc, 'chips', row, state, s, on)),
  );
}

/**
 * One tile of the bag: icon, count badge and value caption.
 *
 * @param {Document} doc The document.
 * @param {Item} item The item.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Handlers} on What the tile calls when chosen.
 * @returns {HTMLElement} The tile.
 */
function bagTile(doc, item, state, s, on) {
  const v = value(item, state.basis);
  const tile = el(doc, 'button', `item ${qualityClass(item.quality)}`);
  tile.setAttribute('type', 'button');
  tile.dataset.id = String(item.id);
  tile.dataset.key = `bag:${item.id}`;
  tile.setAttribute('aria-pressed', String(state.selected === item.id));
  tile.setAttribute(
    'aria-label',
    `${nameOf(item, state.lang)}, ${item.count}, ${full(v, s.units, s.na)}`,
  );
  const frame = picture(doc, item, 'slot');
  if (item.count !== 1) {
    frame.append(el(doc, 'span', 'count', String(item.count)));
  }
  tile.append(
    frame,
    el(doc, 'span', v === null ? 'caption none' : 'caption', short(v, s.units, s.na)),
  );
  tile.addEventListener('click', () => on.pick(item.id));
  return tile;
}

/**
 * One row of the list: name with icon, type, count and the four prices.
 *
 * @param {Document} doc The document.
 * @param {Item} item The item.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Handlers} on What the row's icon calls when chosen.
 * @returns {HTMLElement} The row.
 */
function listRow(doc, item, state, s, on) {
  const row = el(doc, 'tr', state.selected === item.id ? 'chosen' : '');
  row.dataset.id = String(item.id);
  const head = el(doc, 'th');
  head.setAttribute('scope', 'row');
  const pick = el(doc, 'button', `pick ${qualityClass(item.quality)}`);
  pick.setAttribute('type', 'button');
  pick.dataset.key = `list-body:${item.id}`;
  pick.setAttribute('aria-pressed', String(state.selected === item.id));
  pick.setAttribute('aria-label', nameOf(item, state.lang));
  pick.append(picture(doc, item, 'mini'));
  pick.addEventListener('click', () => on.pick(item.id));
  const link = el(doc, 'a', `name ${qualityClass(item.quality)}`, nameOf(item, state.lang));
  outbound(link, `${UMBRAL}/item/${item.id}`);
  const wrap = el(doc, 'div', 'name-cell');
  wrap.append(pick, link);
  head.append(wrap);
  const cells = [
    [s.cats[item.type] ?? item.type, 'dim'],
    [String(item.count), 'num strong'],
    [full(item.auction, s.units, s.na), 'num dim'],
    [full(value(item, 'auction'), s.units, s.na), 'num'],
    [full(item.vendor, s.units, s.na), 'num dim'],
    [full(value(item, 'vendor'), s.units, s.na), 'num'],
  ];
  row.append(head, ...cells.map(([text, cls]) => el(doc, 'td', cls, text)));
  return row;
}

/**
 * Render the list: headings, the first 25 rows or all of them, and the sums
 * over every item the filter leaves.
 *
 * @param {Document} doc The document.
 * @param {Item[]} shown The items the filter leaves, in order.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Handlers} on What the rows call when chosen.
 * @returns {void}
 */
function renderList(doc, shown, state, s, on) {
  const rows = state.showAll ? shown : shown.slice(0, LIST_LIMIT);
  byId(doc, 'list-head').replaceChildren(
    ...s.th.map((text, i) => {
      const th = el(doc, 'th', i < 2 ? '' : 'num', text);
      th.setAttribute('scope', 'col');
      return th;
    }),
  );
  byId(doc, 'list-body').replaceChildren(
    ...(state.view === 'list' ? rows.map((item) => listRow(doc, item, state, s, on)) : []),
  );
  const sums = totals(shown);
  byId(doc, 'list-sums').replaceChildren(
    ...[
      [s.shown(rows.length, shown.length), 'dim'],
      ['', ''],
      [String(sums.units), 'num strong'],
      ['', ''],
      [full(sums.auction, s.units, s.na), 'num gold'],
      ['', ''],
      [full(sums.vendor, s.units, s.na), 'num gold'],
    ].map(([text, cls]) => el(doc, 'td', cls, text)),
  );
  byId(doc, 'show-all').hidden = rows.length === shown.length;
}

/**
 * Render the items the visitor sees, as bag or list, or the text for none.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Handlers} on What the tiles and rows call when chosen.
 * @returns {void}
 */
function renderItems(doc, stock, state, s, on) {
  const shown = shownItems(stock.items, state, s.locale);
  const none = shown.length === 0;
  const empty = byId(doc, 'empty');
  empty.hidden = !none;
  empty.textContent = stock.items.length === 0 ? s.empty(stock.banker) : s.noHits;
  const bag = byId(doc, 'bag');
  bag.hidden = none || state.view !== 'bag';
  bag.replaceChildren(
    ...(state.view === 'bag' ? shown.map((item) => bagTile(doc, item, state, s, on)) : []),
  );
  byId(doc, 'list-wrap').hidden = none || state.view !== 'list';
  renderList(doc, shown, state, s, on);
}

/**
 * Fill one price row of the item panel.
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
 * Render the item panel: the hint, or the chosen item with its count, place
 * and prices. In the narrow layout it is a sheet, open while `state.sheet`.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @returns {void}
 */
function renderPanel(doc, stock, state, s) {
  const item = findItem(stock.items, state.selected);
  byId(doc, 'panel').classList.toggle('open', state.sheet && item !== undefined);
  byId(doc, 'panel-hint').hidden = item !== undefined;
  byId(doc, 'panel-body').hidden = item === undefined;
  if (item === undefined) {
    return;
  }
  byId(doc, 'panel-picture').replaceChildren(
    picture(doc, item, `pslot ${qualityClass(item.quality)}`),
  );
  const name = byId(doc, 'panel-name');
  name.textContent = nameOf(item, state.lang);
  name.setAttribute('class', qualityClass(item.quality));
  outbound(name, `${UMBRAL}/item/${item.id}`);
  const quality = s.quality[Math.max(0, Math.min(item.quality, 5))];
  setText(doc, 'panel-sub', `${quality} · ${s.cats[item.type] ?? item.type}`);
  setText(doc, 'panel-count', String(item.count));
  setText(doc, 'panel-where', placesOf(item, s.loc));
  setText(doc, 'panel-id', String(item.id));
  priceRow(doc, 'auction', item, state, s);
  priceRow(doc, 'vendor', item, state, s);
  const de = state.lang === 'de' ? 'de/' : '';
  outbound(byId(doc, 'panel-wowhead'), `https://www.wowhead.com/forever/${de}item=${item.id}`);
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
  setText(doc, 'footer-sources', s.srcVendor(formatTime(stock.snapshot, s.locale, false)));
}

/**
 * Render the whole page for the visitor's choices.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Handlers} on What tiles, rows and type entries call when chosen.
 * @returns {void}
 */
export function render(doc, stock, state, on) {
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
  renderControls(doc, stock, state, s);
  renderTypes(doc, stock, state, s, on);
  renderItems(doc, stock, state, s, on);
  renderPanel(doc, stock, state, s);
  renderFooter(doc, stock, s);
}

/**
 * Find an element by its focus key below a root.
 *
 * @param {Element} root Where to search.
 * @param {string} key The focus key.
 * @returns {HTMLElement | null} The element, if there is one.
 */
function findKey(root, key) {
  for (const child of Array.from(root.children)) {
    const html = /** @type {HTMLElement} */ (child);
    if (html.dataset?.key === key) {
      return html;
    }
    const deeper = findKey(child, key);
    if (deeper !== null) {
      return deeper;
    }
  }
  return null;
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

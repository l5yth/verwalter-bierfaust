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
 * The vault: its head line, which names the stock and the snapshot at rest
 * and the pinned item otherwise; the controls row with the search field and
 * the type and sort menus; and the bag or the list. The bag keeps every
 * item, the matches first and the rest greyed behind them, then one empty
 * tile per free slot; the list shows the matches only.
 *
 * @module vault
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
import { formatTime, full, short, times } from './format.js';
import {
  bagTiles,
  findItem,
  LIST_LIMIT,
  nameOf,
  partition,
  placeLine,
  textOf,
  totals,
  typeRows,
  unitPrice,
  value,
} from './model.js';
import { qualityIndex } from './search.js';

/**
 * @typedef {import('./i18n.js').Strings} Strings
 * @typedef {import('./model.js').Item} Item
 * @typedef {import('./model.js').Partition} Partition
 * @typedef {import('./model.js').Prices} Prices
 * @typedef {import('./model.js').State} State
 * @typedef {import('./model.js').Stock} Stock
 * @typedef {import('./model.js').Tile} Tile
 */

/**
 * What the vault's tiles and rows call when the visitor uses them.
 *
 * @typedef {object} VaultHandlers
 * @property {(id: number) => void} pick Pin the item with an id, or release it when pinned.
 * @property {(anchor: HTMLElement, item: Item) => void} [tip] Show the tooltip of a tile.
 * @property {() => void} [untip] Hide the tooltip.
 */

/** Sort keys in menu order. */
const SORTS = ['value', 'count', 'name', 'quality'];

/**
 * The menu label of a sort key.
 *
 * @param {Strings} s The texts.
 * @param {string} sort `value`, `count`, `name` or `quality`.
 * @returns {string} The label.
 */
function sortLabel(s, sort) {
  if (sort === 'count') {
    return s.sCount;
  }
  if (sort === 'name') {
    return s.sName;
  }
  if (sort === 'quality') {
    return s.sQuality;
  }
  return s.sValue;
}

/**
 * The line under a pinned item's name: quality, type, and the name in the
 * other language when it differs from the page's.
 *
 * @param {Item} item The item.
 * @param {string} lang `en` or `de`.
 * @param {Strings} s The texts.
 * @returns {string} The line, as in `Common · Ore & Stone · Kupfererz`.
 */
export function subLine(item, lang, s) {
  const other = nameOf(item, lang === 'de' ? 'en' : 'de');
  const parts = [s.quality[qualityIndex(item.quality)], s.cats[item.type] ?? item.type];
  if (other !== nameOf(item, lang)) {
    parts.push(other);
  }
  return parts.join(' · ');
}

/**
 * A pinned item's own text in one row; the vault head cuts it where the room
 * ends. The entries of a list lose their dash, as a dot parts them here.
 *
 * @param {Item} item The item.
 * @param {string} lang `en` or `de`.
 * @returns {string} The row, as in `Requires Level 5 · Use: Restores 58 health`.
 */
function textRow(item, lang) {
  return textOf(item, lang)
    .map((line) => line.replace(/^- /, ''))
    .join(' · ');
}

/**
 * The part after a total that names the price each, left out for a single
 * unit or no price.
 *
 * @param {number | null} each Price each in copper, or `null`.
 * @param {number} count Units.
 * @param {Strings} s The texts.
 * @returns {string} The part, as in ` · 1s 40c each`, or an empty string.
 */
export function eachPart(each, count, s) {
  return each === null || count < 2 ? '' : ` · ${full(each, s.units, s.na)} ${s.eachLc}`;
}

/**
 * The free slots as the page prints them, or `null` when the stock does not
 * count them.
 *
 * @param {Stock} stock The stock.
 * @param {Strings} s The texts.
 * @returns {string | null} The text, as in `34 slots free`.
 */
export function freeText(stock, s) {
  return stock.emptySlots === undefined ? null : s.free(stock.emptySlots);
}

/**
 * Render the vault head: the stock and the snapshot at rest, the pinned item
 * otherwise. The pinned content is rebuilt only when what it shows changes,
 * as the head is a live region.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @returns {void}
 */
function renderHeadLine(doc, stock, state, s) {
  const item = findItem(stock.items, state.selected);
  byId(doc, 'vault-head').classList.toggle('pinned', item !== undefined);
  byId(doc, 'head-rest').hidden = item !== undefined;
  const pin = byId(doc, 'head-pin');
  pin.hidden = item === undefined;
  const free = freeText(stock, s);
  setText(doc, 'head-items', [s.itemsLine(stock.items.length), free].filter(Boolean).join(' · '));
  setText(doc, 'snapshot', s.snapshot(formatTime(stock.snapshot, s.locale, false)));
  if (item === undefined) {
    return;
  }
  const seen = `${item.id} ${state.basis} ${state.lang}`;
  if (pin.dataset.shows === seen) {
    return;
  }
  pin.dataset.shows = seen;
  byId(doc, 'pin-picture').replaceChildren(
    picture(doc, item, `hslot ${qualityClass(item.quality)}`),
  );
  const name = byId(doc, 'pin-name');
  name.textContent = nameOf(item, state.lang);
  name.setAttribute('class', `pin-name ${qualityClass(item.quality)}`);
  const umbral = umbralUrl(item.id, state.lang, stock.prices);
  outbound(name, umbral);
  setText(doc, 'pin-sub', subLine(item, state.lang, s));
  setText(doc, 'pin-text', textRow(item, state.lang));
  setText(doc, 'pin-count', String(item.count));
  const place = placeLine(item, s.loc);
  setText(doc, 'pin-place', place === '' ? '' : ` · ${place}`);
  for (const basis of ['auction', 'vendor']) {
    money(doc, byId(doc, `pin-${basis}-total`), value(item, basis), s);
    setText(doc, `pin-${basis}-each`, eachPart(unitPrice(item, basis), item.count, s));
    byId(doc, `pin-${basis}`).classList.toggle('chosen', state.basis === basis);
  }
  outbound(byId(doc, 'pin-wowhead'), wowheadUrl(item.id, state.lang));
  outbound(byId(doc, 'pin-umbral'), umbral);
}

/**
 * Fill a menu's options when they change. Options are rebuilt only then, so
 * an open menu is not disturbed by a render that changes nothing in it.
 *
 * @param {Document} doc The document.
 * @param {HTMLElement} select The `select` element.
 * @param {Array<[string, string]>} options Value and text of each option.
 * @param {string} chosen The chosen value.
 * @returns {void}
 */
function fillMenu(doc, select, options, chosen) {
  const shows = options.map(([v, text]) => `${v}=${text}`).join('|');
  if (select.dataset.shows !== shows) {
    select.dataset.shows = shows;
    select.replaceChildren(
      ...options.map(([v, text]) => {
        const option = el(doc, 'option', '', text);
        option.setAttribute('value', v);
        return option;
      }),
    );
  }
  /** @type {HTMLSelectElement} */ (select).value = chosen;
}

/**
 * Render the controls row: the search field with its count and clear button,
 * the type and sort menus, and the value and view switches.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Partition} part The matches and the rest.
 * @param {boolean} wide Whether the wide layout is shown; the narrow field is
 *   too short for the long placeholder.
 * @returns {void}
 */
function renderControls(doc, stock, state, s, part, wide) {
  const search = /** @type {HTMLInputElement} */ (byId(doc, 'search'));
  search.setAttribute('placeholder', wide ? s.search : s.searchShort);
  if (search.value !== state.query) {
    search.value = state.query;
  }
  byId(doc, 'search-box').classList.toggle('filtering', part.filtering);
  const count = byId(doc, 'search-count');
  count.hidden = !part.filtering;
  count.classList.toggle('zero', part.matches.length === 0);
  setText(doc, 'search-count', s.hits(part.matches.length, stock.items.length));
  byId(doc, 'search-clear').hidden = state.query === '';

  const rows = typeRows(stock.items, state.basis);
  fillMenu(
    doc,
    byId(doc, 'type-select'),
    rows.map((row) => [
      row.type,
      `${s.cats[row.type]} (${row.count}) · ${short(row.value, s.units, s.na)}`,
    ]),
    state.type,
  );
  const chosen = rows.find((row) => row.type !== 'all' && row.type === state.type);
  setText(doc, 'type-face', chosen ? `${s.cats[chosen.type]} (${chosen.count})` : s.allTypes);
  byId(doc, 'type-menu').classList.toggle('chosen', chosen !== undefined);

  fillMenu(
    doc,
    byId(doc, 'sort-select'),
    SORTS.map((sort) => [sort, sortLabel(s, sort)]),
    state.sort,
  );
  setText(doc, 'sort-face', s.sortBtn(sortLabel(s, state.sort)));

  press(doc, 'basis', ['auction', 'vendor'], state.basis);
  press(doc, 'view', ['bag', 'list'], state.view);
}

/**
 * One tile of the bag: a stack, or the whole item when its stacks are
 * unknown, with the count on the icon and the value below.
 *
 * @param {Document} doc The document.
 * @param {Tile} tile The tile.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {VaultHandlers} on What the tile calls when chosen.
 * @param {boolean} faded Whether the tile is greyed because it does not match.
 * @returns {HTMLElement} The tile.
 */
function bagTile(doc, tile, state, s, on, faded) {
  const { item, count, index } = tile;
  const v = times(unitPrice(item, state.basis), count);
  const button = el(doc, 'button', `item ${qualityClass(item.quality)}${faded ? ' faded' : ''}`);
  button.setAttribute('type', 'button');
  button.dataset.id = String(item.id);
  button.dataset.key = `bag:${item.id}-${index}`;
  button.setAttribute('aria-pressed', String(state.selected === item.id));
  button.setAttribute(
    'aria-label',
    `${nameOf(item, state.lang)}, ${count}, ${full(v, s.units, s.na)}`,
  );
  const frame = picture(doc, item, 'slot');
  if (count !== 1) {
    frame.append(el(doc, 'span', 'count', String(count)));
  }
  button.append(
    frame,
    el(doc, 'span', v === null ? 'caption none' : 'caption', short(v, s.units, s.na)),
  );
  button.addEventListener('click', () => on.pick(item.id));
  // The tooltip follows a mouse or a pen, and keyboard focus; never a finger.
  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') {
      on.tip?.(button, item);
    }
  });
  button.addEventListener('pointerleave', () => on.untip?.());
  button.addEventListener('focus', () => {
    if (button.matches(':focus-visible')) {
      on.tip?.(button, item);
    }
  });
  button.addEventListener('blur', () => on.untip?.());
  return button;
}

/**
 * One empty tile: a free slot of the banker's bags and bank. It is
 * decoration, hidden from screen readers; the free slots are named in text.
 *
 * @param {Document} doc The document.
 * @returns {HTMLElement} The tile.
 */
function freeTile(doc) {
  const tile = el(doc, 'span', 'free');
  tile.setAttribute('aria-hidden', 'true');
  return tile;
}

/**
 * One row of the list: name with icon, type, count and the four prices. A
 * click on the row, or Enter or Space while it has focus, pins its item; the
 * name stays a link to the item's Umbral Market page.
 *
 * @param {Document} doc The document.
 * @param {Item} item The item.
 * @param {Prices} prices Where the auction prices come from; the name links there.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {VaultHandlers} on What the row calls when chosen.
 * @returns {HTMLElement} The row.
 */
function listRow(doc, item, prices, state, s, on) {
  const chosen = state.selected === item.id;
  const row = el(doc, 'tr', chosen ? 'chosen' : '');
  row.dataset.id = String(item.id);
  row.dataset.key = `list-body:${item.id}`;
  row.setAttribute('tabindex', '0');
  if (chosen) {
    row.setAttribute('aria-current', 'true');
  }
  const head = el(doc, 'th');
  head.setAttribute('scope', 'row');
  const link = el(doc, 'a', `name ${qualityClass(item.quality)}`, nameOf(item, state.lang));
  outbound(link, umbralUrl(item.id, state.lang, prices));
  // Following the link opens the item's page; it does not pin the row.
  link.addEventListener('click', (event) => event.stopPropagation());
  const wrap = el(doc, 'div', 'name-cell');
  wrap.append(picture(doc, item, `mini ${qualityClass(item.quality)}`), link);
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
  row.addEventListener('click', () => on.pick(item.id));
  row.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target === row) {
      event.preventDefault();
      on.pick(item.id);
    }
  });
  return row;
}

/**
 * Render the list: headings, the first 25 matches or all of them, and the
 * sums over every match.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {Item[]} matches The matches, in order.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {VaultHandlers} on What the rows call when chosen.
 * @returns {void}
 */
function renderList(doc, stock, matches, state, s, on) {
  const rows = state.showAll ? matches : matches.slice(0, LIST_LIMIT);
  byId(doc, 'list-head').replaceChildren(
    ...s.th.map((text, i) => {
      const th = el(doc, 'th', i < 2 ? '' : 'num', text);
      th.setAttribute('scope', 'col');
      return th;
    }),
  );
  byId(doc, 'list-body').replaceChildren(
    ...(state.view === 'list'
      ? rows.map((item) => listRow(doc, item, stock.prices, state, s, on))
      : []),
  );
  const sums = totals(matches);
  byId(doc, 'list-sums').replaceChildren(
    ...[
      [s.shown(rows.length, stock.items.length), 'dim'],
      ['', ''],
      [String(sums.units), 'num strong'],
      ['', ''],
      [full(sums.auction, s.units, s.na), 'num gold'],
      ['', ''],
      [full(sums.vendor, s.units, s.na), 'num gold'],
    ].map(([text, cls]) => el(doc, 'td', cls, text)),
  );
  byId(doc, 'show-all').hidden = rows.length === matches.length;
}

/**
 * Render the two lines of the narrow layout, which the wide one never shows:
 * above the bag, while a filter is on, how many items match, and that none
 * does; under the bag, the free slots.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {Partition} part The matches and the rest.
 * @returns {void}
 */
function renderNarrowLines(doc, stock, state, s, part) {
  const hits = part.matches.length;
  const line = byId(doc, 'match-line');
  line.hidden = !part.filtering;
  line.classList.toggle('zero', hits === 0);
  const counted = s.match(hits, stock.items.length);
  setText(doc, 'match-line', hits === 0 ? `${counted} · ${s.noHits}` : counted);
  const free = freeText(stock, s);
  byId(doc, 'free-line').hidden = free === null || state.view !== 'bag';
  setText(doc, 'free-line', free ?? '');
}

/**
 * Render the bag or the list, and the notice above them: the empty vault,
 * or a filter that matches nothing.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {VaultHandlers} on What the tiles and rows call when chosen.
 * @param {Partition} part The matches and the rest.
 * @returns {void}
 */
function renderItems(doc, stock, state, s, on, part) {
  const vacant = stock.items.length === 0;
  const unmatched = part.filtering && part.matches.length === 0;
  const empty = byId(doc, 'empty');
  empty.hidden = !vacant && !unmatched;
  // The narrow layout says "no match" in its match line instead.
  empty.classList.toggle('nomatch', !vacant && unmatched);
  setText(doc, 'empty', vacant ? s.empty(stock.banker) : s.noHits);
  renderNarrowLines(doc, stock, state, s, part);
  const tiles =
    state.view === 'bag'
      ? [
          ...bagTiles(part.matches).map((tile) => bagTile(doc, tile, state, s, on, false)),
          ...bagTiles(part.rest).map((tile) => bagTile(doc, tile, state, s, on, true)),
          ...Array.from({ length: stock.emptySlots ?? 0 }, () => freeTile(doc)),
        ]
      : [];
  const bag = byId(doc, 'bag');
  bag.hidden = tiles.length === 0;
  bag.replaceChildren(...tiles);
  byId(doc, 'list-wrap').hidden = state.view !== 'list' || part.matches.length === 0;
  renderList(doc, stock, part.matches, state, s, on);
}

/**
 * Render the vault for the visitor's choices.
 *
 * @param {Document} doc The document.
 * @param {Stock} stock The stock.
 * @param {State} state The visitor's choices.
 * @param {Strings} s The texts.
 * @param {VaultHandlers} on What the tiles and rows call when chosen.
 * @param {boolean} wide Whether the wide layout is shown.
 * @returns {void}
 */
export function renderVault(doc, stock, state, s, on, wide) {
  // The tiles are rebuilt below; a tooltip would point at one that is gone.
  on.untip?.();
  const part = partition(stock.items, state, s.locale);
  renderHeadLine(doc, stock, state, s);
  renderControls(doc, stock, state, s, part, wide);
  renderItems(doc, stock, state, s, on, part);
}

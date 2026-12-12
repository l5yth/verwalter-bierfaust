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
 * The page's behaviour: loads the stock, keeps the visitor's choices and
 * renders again on every change.
 *
 * @module app
 */

import { byId } from './dom.js';
import { pickLanguage, STORAGE_KEY, strings } from './i18n.js';
import { partition } from './model.js';
import { queryWords } from './search.js';
import { tooltip } from './tooltip.js';
import { focusKey, refocus, render } from './view.js';

/**
 * @typedef {import('./model.js').State} State
 * @typedef {import('./model.js').Stock} Stock
 * @typedef {import('./tooltip.js').Viewport} Viewport
 */

/**
 * What the page needs from the browser.
 *
 * @typedef {object} Host
 * @property {Document} document The page.
 * @property {(url: string, init: RequestInit) => Promise<Response>} fetch Loads a file.
 * @property {Storage | null} storage Where the language choice is kept, if anywhere.
 * @property {readonly string[]} languages The browser's languages, most wanted first.
 * @property {() => Viewport} viewport The window's size and scroll, and its layout.
 * @property {(listener: () => void) => void} watchLayout Call a listener whenever the
 *   window passes between the wide and the narrow layout.
 */

/** The media query of the wide layout, as the style sheets have it. */
export const WIDE = '(min-width: 900px)';

/**
 * The running page.
 *
 * @typedef {object} App
 * @property {State} state The visitor's choices.
 * @property {(change: Partial<State>) => void} update Change choices and render.
 * @property {() => void} release Release the pinned item, which shuts the narrow sheet.
 */

/** Where the build puts the stock. */
export const STOCK_URL = 'data/stock.json';

/**
 * The choices of a first visit: bag, value, auction, all types.
 *
 * @param {string} lang `en` or `de`.
 * @returns {State} The choices.
 */
export function initialState(lang) {
  return {
    lang,
    basis: 'auction',
    sort: 'value',
    view: 'bag',
    type: 'all',
    query: '',
    selected: null,
    showAll: false,
  };
}

/**
 * The stored language choice. Storage may be missing or refuse access.
 *
 * @param {Storage | null} storage The storage.
 * @returns {string | null} The stored value, if any.
 */
export function readLanguage(storage) {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * Store the language choice, where storage allows it.
 *
 * @param {Storage | null} storage The storage.
 * @param {string} lang `en` or `de`.
 * @returns {void}
 */
export function storeLanguage(storage, lang) {
  try {
    storage?.setItem(STORAGE_KEY, lang);
  } catch {
    // Storage is full or blocked: the choice holds for this visit only.
  }
}

/**
 * The browser as the page sees it.
 *
 * @param {Window} win The browser window.
 * @returns {Host} The host.
 */
export function hostOf(win) {
  /** @type {Storage | null} */
  let storage = null;
  try {
    storage = win.localStorage;
  } catch {
    // Access to storage throws where the visitor blocks it.
  }
  const nav = win.navigator;
  return {
    document: win.document,
    fetch: (url, init) => win.fetch(url, init),
    storage,
    languages: nav.languages?.length ? nav.languages : [nav.language ?? ''],
    viewport: () => ({
      // Without the scrollbar, which innerWidth counts in: a tooltip placed
      // under it would make the page scroll sideways.
      width: win.document.documentElement.clientWidth,
      height: win.innerHeight,
      x: win.scrollX,
      y: win.scrollY,
      wide: win.matchMedia(WIDE).matches,
    }),
    watchLayout: (listener) => win.matchMedia(WIDE).addEventListener('change', listener),
  };
}

/**
 * Bind a click handler to the element with an id.
 *
 * @param {Document} doc The document.
 * @param {string} id The id.
 * @param {() => void} handler The handler.
 * @returns {void}
 */
function onClick(doc, id, handler) {
  byId(doc, id).addEventListener('click', handler);
}

/**
 * Start the page on a loaded stock: render it, mark the body ready and
 * answer the visitor's input.
 *
 * @param {Host} host The browser.
 * @param {Stock} stock The stock.
 * @returns {App} The running page.
 */
export function start(host, stock) {
  const doc = host.document;
  const state = initialState(pickLanguage(readLanguage(host.storage), host.languages));
  const tips = tooltip(doc, host.viewport, () => state.lang);
  const on = {
    pick: (/** @type {number} */ id) => update({ selected: state.selected === id ? null : id }),
    type: (/** @type {string} */ type) => update({ type, showAll: false }),
    tip: tips.show,
    untip: tips.hide,
  };

  /**
   * Change choices and render again, keeping focus on a rebuilt control.
   *
   * @param {Partial<State>} change The new choices.
   * @returns {void}
   */
  function update(change) {
    const key = focusKey(doc);
    Object.assign(state, change);
    render(doc, stock, state, on, host.viewport().wide);
    refocus(doc, key);
  }

  /**
   * Release the pinned item and give focus to its first tile or its row, as
   * the button that released it is gone.
   *
   * @returns {void}
   */
  function release() {
    const id = state.selected;
    update({ selected: null });
    refocus(doc, state.view === 'bag' ? `bag:${id}-0` : `list-body:${id}`);
  }

  /**
   * Empty the search field.
   *
   * @returns {void}
   */
  function clearSearch() {
    update({ query: '', showAll: false });
  }

  for (const lang of ['en', 'de']) {
    onClick(doc, `lang-${lang}`, () => {
      storeLanguage(host.storage, lang);
      update({ lang });
    });
  }
  for (const basis of ['auction', 'vendor']) {
    onClick(doc, `basis-${basis}`, () => update({ basis }));
  }
  for (const view of ['bag', 'list']) {
    onClick(doc, `view-${view}`, () => update({ view }));
  }
  onClick(doc, 'show-all', () => update({ showAll: true }));
  onClick(doc, 'pin-release', release);
  onClick(doc, 'panel-close', release);
  const typeMenu = /** @type {HTMLSelectElement} */ (byId(doc, 'type-select'));
  typeMenu.addEventListener('change', () => update({ type: typeMenu.value, showAll: false }));
  const sortMenu = /** @type {HTMLSelectElement} */ (byId(doc, 'sort-select'));
  sortMenu.addEventListener('change', () => update({ sort: sortMenu.value }));

  const search = /** @type {HTMLInputElement} */ (byId(doc, 'search'));
  search.addEventListener('input', () => update({ query: search.value, showAll: false }));
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      // The field's Escape empties it; it does not also release the pin.
      event.stopPropagation();
      clearSearch();
    } else if (event.key === 'Enter' && queryWords(state.query).length > 0) {
      const first = partition(stock.items, state, strings(state.lang).locale).matches[0];
      if (first !== undefined) {
        update({ selected: first.id });
      }
    }
  });
  onClick(doc, 'search-clear', () => {
    clearSearch();
    search.focus();
  });
  doc.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') {
      return;
    }
    // Escape dismisses the tooltip, and releases a pinned item.
    tips.hide();
    if (state.selected !== null && event.target !== search) {
      release();
    }
  });

  // The placeholder and the tooltip depend on the layout; render again when it flips.
  host.watchLayout(() => update({}));
  render(doc, stock, state, on, host.viewport().wide);
  doc.body.dataset.ready = 'true';
  return { state, update, release };
}

/**
 * Load the stock and start the page; on failure, say so in the vault.
 *
 * @param {Window} win The browser window.
 * @returns {Promise<App | null>} The running page, or `null` when the stock did not load.
 */
export async function boot(win) {
  const host = hostOf(win);
  const doc = host.document;
  const lang = pickLanguage(readLanguage(host.storage), host.languages);
  doc.documentElement.lang = lang;
  const empty = byId(doc, 'empty');
  empty.textContent = strings(lang).loading;
  try {
    const response = await host.fetch(STOCK_URL, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`${STOCK_URL}: HTTP ${response.status}`);
    }
    return start(host, /** @type {Stock} */ (await response.json()));
  } catch (error) {
    empty.textContent = strings(lang).failed;
    console.error(error);
    return null;
  }
}

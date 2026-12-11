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
 * @file Unit tests of the page's behaviour: loading, choices, the language
 * memory, the pin and the sheet, as far as they need no browser.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  boot,
  hostOf,
  initialState,
  readLanguage,
  STOCK_URL,
  start,
  storeLanguage,
} from '../../../src/js/app.js';
import { STORAGE_KEY } from '../../../src/js/i18n.js';
import { FakeStorage, fakeWindow, fixtureStock } from '../../helpers/dom.js';

/**
 * Start the page on a stock in a fake window.
 *
 * @param {object} [options] Options of {@link fakeWindow}.
 * @param {any} [stock] The stock; the fixture when left out.
 * @returns {{ app: any, doc: any, storage: any }} The running page.
 */
function run(options = {}, stock = fixtureStock()) {
  const { window, document, storage } = fakeWindow(options);
  const app = start(hostOf(/** @type {any} */ (window)), stock);
  return { app, doc: document, storage };
}

/**
 * Ids of the bag tiles in order.
 *
 * @param {any} doc The document.
 * @returns {number[]} The ids.
 */
function bagIds(doc) {
  return doc.$('bag').children.map((/** @type {any} */ t) => Number(t.dataset.id));
}

/**
 * A stock of `n` made-up items.
 *
 * @param {number} n How many.
 * @returns {any} The stock.
 */
function bigStock(n) {
  const stock = fixtureStock();
  stock.items = Array.from({ length: n }, (_, i) => ({
    id: 1000 + i,
    name: { en: `Thing ${i}`, de: `Ding ${i}` },
    quality: 1,
    type: 'other',
    count: 1,
    where: { bank: 1 },
    icon: null,
    auction: 100 + i,
    vendor: null,
  }));
  return stock;
}

test('initialState is the first visit: bag, value, auction, all types, nothing pinned', () => {
  assert.deepEqual(initialState('de'), {
    lang: 'de',
    basis: 'auction',
    sort: 'value',
    view: 'bag',
    type: 'all',
    query: '',
    selected: null,
    showAll: false,
  });
});

test('start renders once and marks the body ready', () => {
  const { app, doc } = run();
  assert.equal(doc.body.dataset.ready, 'true');
  assert.equal(app.state.lang, 'en');
  assert.equal(bagIds(doc).length, 12);
});

/**
 * Choose an option of a menu, as the visitor does.
 *
 * @param {any} doc The document.
 * @param {string} id Id of the `select`.
 * @param {string} value The option's value.
 * @returns {void}
 */
function choose(doc, id, value) {
  doc.$(id).value = value;
  doc.$(id).dispatch('change');
}

/**
 * Type into the search field, as the visitor does.
 *
 * @param {any} doc The document.
 * @param {string} text The text.
 * @returns {void}
 */
function type(doc, text) {
  doc.$('search').value = text;
  doc.$('search').dispatch('input');
}

/**
 * Ids of the bag tiles at full strength.
 *
 * @param {any} doc The document.
 * @returns {number[]} The ids.
 */
function matchIds(doc) {
  return doc
    .$('bag')
    .children.filter((/** @type {any} */ t) => !t.classList.contains('faded'))
    .map((/** @type {any} */ t) => Number(t.dataset.id));
}

test('D3 the sort menu and the value switch change the order', () => {
  const { doc, app } = run();
  choose(doc, 'sort-select', 'count');
  assert.equal(app.state.sort, 'count');
  assert.deepEqual(
    bagIds(doc),
    [2770, 2589, 6522, 774, 1179, 2318, 249399, 11084, 286979, 248704, 4238, 4632],
  );
  assert.equal(doc.$('sort-face').textContent, 'Sort: Count');
  choose(doc, 'sort-select', 'value');
  doc.$('basis-vendor').click();
  assert.deepEqual(
    bagIds(doc),
    [2589, 2770, 774, 2318, 249399, 4238, 6522, 1179, 11084, 4632, 286979, 248704],
  );
  assert.ok(doc.$('sum-vendor').classList.contains('active'));
  doc.$('basis-auction').click();
  assert.ok(doc.$('sum-auction').classList.contains('active'));
});

test('D4 and D5 the type menu, the chips and the search grey the bag', () => {
  const { doc, app } = run();
  choose(doc, 'type-select', 'other');
  assert.equal(app.state.type, 'other');
  assert.deepEqual(matchIds(doc), [248704, 4238, 4632]);
  assert.equal(bagIds(doc).length, 12);
  type(doc, 'linen');
  assert.deepEqual(matchIds(doc), [4238]);
  doc.$('chips').children[0].click();
  assert.equal(app.state.type, 'all');
  assert.deepEqual(matchIds(doc), [2589, 4238]);
});

test('D7 thirty items show 25 rows and Show all, then 30 rows', () => {
  const { doc, app } = run({}, bigStock(30));
  doc.$('view-list').click();
  assert.equal(app.state.view, 'list');
  assert.equal(doc.$('list-body').children.length, 25);
  assert.equal(doc.$('show-all').hidden, false);
  assert.equal(doc.$('show-all').textContent, 'Show all');
  assert.equal(doc.$('list-sums').children[0].textContent, '25 of 30 items shown');
  doc.$('show-all').click();
  assert.equal(doc.$('list-body').children.length, 30);
  assert.equal(doc.$('show-all').hidden, true);
  assert.equal(doc.$('list-sums').children[0].textContent, '30 of 30 items shown');
  doc.$('view-bag').click();
  assert.equal(bagIds(doc).length, 30);
  assert.equal(doc.$('list-body').children.length, 0);
});

test('D9 the language switch is stored and wins over the browser', () => {
  const storage = new FakeStorage();
  const first = run({ languages: ['de-DE'], storage });
  assert.equal(first.app.state.lang, 'de');
  assert.equal(first.doc.documentElement.lang, 'de');
  first.doc.$('lang-en').click();
  assert.equal(first.doc.documentElement.lang, 'en');
  assert.equal(storage.getItem(STORAGE_KEY), 'en');
  const again = run({ languages: ['de-DE'], storage });
  assert.equal(again.app.state.lang, 'en');
  again.doc.$('lang-de').click();
  assert.equal(storage.getItem(STORAGE_KEY), 'de');
  assert.equal(run({ languages: ['en-US'], storage: new FakeStorage() }).app.state.lang, 'en');
});

test('D10 a tile opens the sheet; Close and Escape release the item and return focus', () => {
  const { doc, app } = run();
  doc.$('bag').children[2].focus();
  doc.$('bag').children[2].click();
  assert.equal(app.state.selected, 2770);
  assert.ok(doc.$('panel').classList.contains('open'));
  assert.equal(doc.activeElement.dataset.key, 'bag:2770-0');
  doc.$('panel-close').focus();
  doc.$('panel-close').click();
  assert.equal(app.state.selected, null);
  assert.ok(!doc.$('panel').classList.contains('open'));
  assert.equal(doc.activeElement.dataset.key, 'bag:2770-0');
  doc.$('bag').children[2].click();
  doc.dispatch('keydown', { key: 'Enter' });
  assert.equal(app.state.selected, 2770);
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(app.state.selected, null);
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(app.state.selected, null);
  doc.$('view-list').click();
  doc.$('list-body').children[0].click();
  assert.equal(app.state.selected, 11084);
  app.release();
  assert.equal(app.state.selected, null);
  assert.equal(doc.activeElement.dataset.key, 'list-body:11084');
});

test('RD2 a second click releases; so does the release button, which returns focus', () => {
  const { doc, app } = run();
  doc.$('bag').children[2].click();
  assert.equal(app.state.selected, 2770);
  assert.equal(doc.$('head-pin').hidden, false);
  doc.$('bag').children[2].click();
  assert.equal(app.state.selected, null);
  assert.equal(doc.$('head-pin').hidden, true);
  doc.$('bag').children[0].click();
  doc.$('bag').children[2].click();
  assert.equal(app.state.selected, 2770, 'one item at a time');
  doc.$('pin-release').focus();
  doc.$('pin-release').click();
  assert.equal(app.state.selected, null);
  assert.equal(doc.activeElement.dataset.key, 'bag:2770-0');
});

test('RD2 the pin survives sorting, filtering, the view and the language', () => {
  const { doc, app } = run();
  doc.$('bag').children[2].click();
  choose(doc, 'sort-select', 'name');
  choose(doc, 'type-select', 'other');
  doc.$('view-list').click();
  doc.$('lang-de').click();
  assert.equal(app.state.selected, 2770);
  assert.equal(doc.$('pin-name').textContent, 'Kupfererz');
});

test('RD3 Enter in the field pins the first match; Escape there empties it only', () => {
  const { doc, app } = run();
  doc.$('search').dispatch('keydown', { key: 'Enter' });
  assert.equal(app.state.selected, null, 'no word, nothing pinned');
  type(doc, 'linen');
  doc.$('search').dispatch('keydown', { key: 'Enter' });
  assert.equal(app.state.selected, 2589);
  type(doc, 'zzzz');
  doc.$('search').dispatch('keydown', { key: 'Enter' });
  assert.equal(app.state.selected, 2589, 'no match, the pin stays');
  doc.$('search').dispatch('keydown', { key: 'a' });
  const esc = doc.$('search').dispatch('keydown', { key: 'Escape' });
  assert.ok(esc.propagationStopped);
  assert.equal(app.state.query, '');
  assert.equal(doc.$('search').value, '');
  assert.equal(app.state.selected, 2589);
  doc.$('search').focus();
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(app.state.selected, 2589, 'an Escape from the field never releases');
});

test('RD3 the clear button empties the field and returns focus to it', () => {
  const { doc, app } = run();
  type(doc, 'linen');
  assert.equal(doc.$('search-clear').hidden, false);
  doc.$('search-clear').focus();
  doc.$('search-clear').click();
  assert.equal(app.state.query, '');
  assert.equal(doc.$('search-clear').hidden, true);
  assert.equal(doc.activeElement, doc.$('search'));
  assert.equal(matchIds(doc).length, 12);
});

test('RD7 passing between the layouts renders the page again', () => {
  const { window, document, layout } = fakeWindow();
  start(hostOf(/** @type {any} */ (window)), fixtureStock());
  assert.equal(document.$('search').getAttribute('placeholder'), 'Search: name, type, quality');
  assert.equal(layout.listeners.length, 1);
  layout.wide = false;
  layout.listeners[0]();
  assert.equal(document.$('search').getAttribute('placeholder'), 'Search');
});

test('readLanguage and storeLanguage survive missing or blocked storage', () => {
  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };
  assert.equal(readLanguage(null), null);
  assert.equal(readLanguage(/** @type {any} */ (blocked)), null);
  assert.doesNotThrow(() => storeLanguage(/** @type {any} */ (blocked), 'de'));
  assert.doesNotThrow(() => storeLanguage(null, 'de'));
  const storage = new FakeStorage();
  storeLanguage(/** @type {any} */ (storage), 'de');
  assert.equal(readLanguage(/** @type {any} */ (storage)), 'de');
});

test('hostOf reads storage, languages and fetch from the window', async () => {
  const { window } = fakeWindow({ languages: ['de-AT', 'en'] });
  const host = hostOf(/** @type {any} */ (window));
  assert.equal(host.storage, window.localStorage);
  assert.deepEqual(host.languages, ['de-AT', 'en']);
  const response = await host.fetch(STOCK_URL, {});
  assert.equal(response.ok, true);
  const locked = {
    ...window,
    get localStorage() {
      throw new Error('SecurityError');
    },
    navigator: { languages: [], language: 'de-CH' },
  };
  const lockedHost = hostOf(/** @type {any} */ (locked));
  assert.equal(lockedHost.storage, null);
  assert.deepEqual(lockedHost.languages, ['de-CH']);
  assert.deepEqual(hostOf(/** @type {any} */ ({ ...window, navigator: {} })).languages, ['']);
});

test('boot loads the stock and starts the page', async () => {
  const { window, document, requests } = fakeWindow({ languages: ['de-DE'] });
  const app = await boot(/** @type {any} */ (window));
  assert.ok(app);
  assert.deepEqual(requests, ['data/stock.json']);
  assert.equal(document.body.dataset.ready, 'true');
  assert.equal(document.documentElement.lang, 'de');
});

test('boot says so when the stock does not load', async (t) => {
  t.mock.method(console, 'error', () => {});
  const missing = fakeWindow({ status: 404 });
  assert.equal(await boot(/** @type {any} */ (missing.window)), null);
  assert.equal(missing.document.$('empty').textContent, 'The stock could not be loaded.');
  assert.equal(missing.document.body.dataset.ready, undefined);
  const broken = fakeWindow({ languages: ['de'] });
  broken.window.fetch = async () => {
    throw new TypeError('offline');
  };
  assert.equal(await boot(/** @type {any} */ (broken.window)), null);
  assert.equal(broken.document.$('empty').textContent, 'Der Bestand konnte nicht geladen werden.');
});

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
 * memory and the sheet (ACCEPTANCE D2 to D10 as far as they need no browser).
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

test('initialState is the first visit of SPEC K4', () => {
  assert.deepEqual(initialState('de'), {
    lang: 'de',
    basis: 'auction',
    sort: 'value',
    view: 'bag',
    type: 'all',
    query: '',
    selected: null,
    sheet: false,
    showAll: false,
  });
});

test('start renders once and marks the body ready', () => {
  const { app, doc } = run();
  assert.equal(doc.body.dataset.ready, 'true');
  assert.equal(app.state.lang, 'en');
  assert.equal(bagIds(doc).length, 12);
});

test('D3 the switches change sort and basis', () => {
  const { doc } = run();
  doc.$('sort-count').click();
  assert.deepEqual(
    bagIds(doc),
    [2770, 2589, 6522, 774, 1179, 2318, 249399, 11084, 286979, 248704, 4238, 4632],
  );
  assert.equal(doc.$('sort-count').getAttribute('aria-pressed'), 'true');
  assert.equal(doc.$('sort-value').getAttribute('aria-pressed'), 'false');
  doc.$('sort-name').click();
  doc.$('sort-quality').click();
  doc.$('sort-value').click();
  doc.$('basis-vendor').click();
  assert.deepEqual(
    bagIds(doc),
    [2589, 2770, 774, 2318, 249399, 4238, 6522, 1179, 11084, 4632, 286979, 248704],
  );
  assert.ok(doc.$('sum-vendor').classList.contains('active'));
  doc.$('basis-auction').click();
  assert.ok(doc.$('sum-auction').classList.contains('active'));
});

test('D4 and D5 type entries and the search box filter the bag', () => {
  const { doc, app } = run();
  doc.$('types').children[11].click();
  assert.equal(app.state.type, 'other');
  assert.deepEqual(bagIds(doc), [248704, 4238, 4632]);
  doc.$('search').value = 'linen';
  doc.$('search').dispatch('input');
  assert.deepEqual(bagIds(doc), [4238]);
  doc.$('chips').children[0].click();
  assert.deepEqual(bagIds(doc), [2589, 4238]);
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

test('D10 a tile opens the sheet; Close and Escape shut it and return focus', () => {
  const { doc, app } = run();
  doc.$('bag').children[2].focus();
  doc.$('bag').children[2].click();
  assert.equal(app.state.selected, 2770);
  assert.equal(app.state.sheet, true);
  assert.ok(doc.$('panel').classList.contains('open'));
  assert.equal(doc.activeElement.dataset.key, 'bag:2770');
  doc.$('panel-close').focus();
  doc.$('panel-close').click();
  assert.equal(app.state.sheet, false);
  assert.equal(app.state.selected, 2770);
  assert.ok(!doc.$('panel').classList.contains('open'));
  assert.equal(doc.activeElement.dataset.key, 'bag:2770');
  doc.$('bag').children[2].click();
  doc.dispatch('keydown', { key: 'Enter' });
  assert.equal(app.state.sheet, true);
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(app.state.sheet, false);
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(app.state.sheet, false);
  doc.$('view-list').click();
  doc.$('list-body').children[0].children[0].one('pick').click();
  assert.equal(app.state.selected, 11084);
  app.close();
  assert.equal(doc.activeElement.dataset.key, 'list-body:11084');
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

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
 * @file Unit tests of the item details against the DOM fakes: the links into
 * the auction house the page's prices come from, the item's text in the
 * tooltip, the pinned line and the sheet, and the footer's links.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { initialState } from '../../../src/js/app.js';
import { umbralUrl } from '../../../src/js/dom.js';
import { findItem, textOf } from '../../../src/js/model.js';
import { fillTip, placeTip } from '../../../src/js/tooltip.js';
import { render } from '../../../src/js/view.js';
import { FakeDocument } from '../../helpers/dom.js';

// Dates print in the time zone of the acceptance checks.
process.env.TZ = 'Europe/Berlin';

/** The pouch of the fixture. */
const POUCH = 4496;

/** The crate, whose text holds a list. */
const CRATE = 248687;

/** The item without a text. */
const HOPS = 1274;

/** The pouch's Umbral Market page in the house of the prices, by language. */
const UMBRAL = {
  en: 'https://umbralmarket.com/forever/item/4496?region=eu&set=D&faction=horde',
  de: 'https://umbralmarket.com/forever/de/item/4496?region=eu&set=D&faction=horde',
};

/**
 * A fresh copy of the stock whose items carry their text.
 *
 * @returns {any} The stock.
 */
function textStock() {
  return JSON.parse(
    readFileSync(new URL('../../fixtures/expected-stock-text.json', import.meta.url), 'utf8'),
  );
}

/**
 * Render a stock for some choices.
 *
 * @param {object} [change] Choices over the defaults.
 * @param {any} [stock] The stock; the one with texts when left out.
 * @returns {FakeDocument} The page.
 */
function draw(change = {}, stock = textStock()) {
  const doc = new FakeDocument();
  const on = { pick: () => {}, type: () => {} };
  render(/** @type {any} */ (doc), stock, { ...initialState('en'), ...change }, on);
  return doc;
}

/**
 * Assert that an element is a link to an address that opens in a new tab and
 * tells the target nothing.
 *
 * @param {import('../../helpers/dom.js').FakeElement | undefined} link The element.
 * @param {string} href The address.
 * @returns {void}
 */
function leadsTo(link, href) {
  assert.ok(link, `a link to ${href}`);
  assert.equal(link.getAttribute('href'), href);
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
}

test('ND1 every Umbral Market link opens the house of the prices, in the page language', () => {
  for (const lang of /** @type {const} */ (['en', 'de'])) {
    const doc = draw({ lang, selected: POUCH, view: 'list' });
    for (const id of ['pin-name', 'pin-umbral', 'panel-name', 'panel-umbral']) {
      leadsTo(doc.$(id), UMBRAL[lang]);
    }
    const row = doc.$('list-body').children.find((tr) => tr.dataset.id === String(POUCH));
    leadsTo(row?.tags('a')[0], UMBRAL[lang]);
    const wowhead = `https://www.wowhead.com/forever/${lang === 'de' ? 'de/' : ''}item=4496`;
    leadsTo(doc.$('pin-wowhead'), wowhead);
    leadsTo(doc.$('panel-wowhead'), wowhead);
  }
});

test('ND1 the Umbral Market links are named in both languages', () => {
  const en = draw({ selected: POUCH });
  assert.equal(en.$('pin-umbral').getAttribute('aria-label'), 'Open on Umbral Market');
  assert.equal(en.$('panel-umbral-label').textContent, 'Open on Umbral Market');
  const de = draw({ selected: POUCH, lang: 'de' });
  assert.equal(de.$('pin-umbral').getAttribute('aria-label'), 'Auf Umbral Market öffnen');
  assert.equal(de.$('panel-umbral-label').textContent, 'Auf Umbral Market öffnen');
});

test('ND1 the address follows the prices of the stock', () => {
  const stock = textStock();
  Object.assign(stock.prices, { region: 'us', set: 'B', faction: 'alliance' });
  const doc = draw({ selected: POUCH }, stock);
  const us = 'https://umbralmarket.com/forever/item/4496?region=us&set=B&faction=alliance';
  leadsTo(doc.$('pin-umbral'), us);
  assert.equal(umbralUrl(POUCH, 'en', stock.prices), us);
});

/**
 * The texts of an item's tooltip between its stock and its values.
 *
 * @param {number} id Item id.
 * @param {string} lang `en` or `de`.
 * @returns {string[]} The lines.
 */
function tipText(id, lang) {
  const doc = new FakeDocument();
  const tip = doc.$('tip');
  const item = findItem(textStock().items, id);
  fillTip(/** @type {any} */ (doc), /** @type {any} */ (tip), /** @type {any} */ (item), lang);
  const kinds = tip.children.map((line) => line.className);
  const from = kinds.indexOf('tip-meta') + 1;
  const to = kinds.indexOf('tip-row first');
  assert.ok(kinds.slice(from, to).every((kind) => kind === 'tip-line'));
  return tip.children.slice(from, to).map((line) => line.textContent);
}

test('ND2 the tooltip holds the text between the stock and the values', () => {
  assert.deepEqual(tipText(POUCH, 'en'), ['6 Slot Bag']);
  assert.deepEqual(tipText(POUCH, 'de'), ['6 Platz Behälter']);
  assert.deepEqual(tipText(2101, 'de'), [
    '6 Slot Quiver',
    'Equip: Increases ranged attack speed by 10%.',
  ]);
  assert.deepEqual(tipText(CRATE, 'en').slice(-2), ['- 10 Silver Ore', '- 20 Iron Ore']);
  for (const item of textStock().items) {
    for (const lang of /** @type {const} */ (['en', 'de'])) {
      assert.deepEqual(tipText(item.id, lang), item.text?.[lang] ?? [], `${item.id} ${lang}`);
    }
  }
  assert.deepEqual(tipText(HOPS, 'en'), []);
});

test('ND2 a tall tooltip takes the side with more room and stays in the window', () => {
  const view = { width: 1440, height: 500, x: 0, y: 0, wide: true };
  const at = (/** @type {number} */ top) => ({
    left: 500,
    top,
    right: 560,
    bottom: top + 60,
    width: 60,
    height: 60,
  });
  const tall = { width: 200, height: 300 };
  assert.deepEqual(placeTip(tall, at(120), view), { left: 430, top: 188, below: true });
  assert.deepEqual(placeTip(tall, at(200), view), { left: 430, top: 192, below: true });
  assert.deepEqual(placeTip(tall, at(260), view), { left: 430, top: 8, below: false });
  assert.deepEqual(placeTip(tall, at(320), view), { left: 430, top: 12, below: false });
  const taller = { width: 200, height: 600 };
  assert.equal(placeTip(taller, at(200), view).top, 8, 'its first line stays in sight');
});

test('ND3 the pinned line has the text in one row, in the page language', () => {
  const row = (/** @type {number} */ selected, lang = 'en') =>
    draw({ selected, lang }).$('pin-text').textContent;
  assert.equal(row(POUCH), '6 Slot Bag');
  assert.equal(row(POUCH, 'de'), '6 Platz Behälter');
  assert.equal(
    row(CRATE),
    'Crafting Reagent · Requires Level 10 · Use: Fill the crate with any bundle from the following list: · 10 Silver Ore · 20 Iron Ore',
  );
  assert.equal(row(HOPS), '');
});

test('ND4 the sheet lists the text, and hides the place of a missing one', () => {
  const shown = (/** @type {number} */ selected, lang = 'en') => {
    const box = draw({ selected, lang }).$('panel-text');
    return box.hidden ? null : box.children.map((line) => line.textContent);
  };
  assert.deepEqual(shown(POUCH), ['6 Slot Bag']);
  assert.deepEqual(shown(POUCH, 'de'), ['6 Platz Behälter']);
  assert.equal(shown(CRATE)?.length, 5);
  assert.equal(shown(HOPS), null);
});

test('ND4 the sheet opens at its top for another item, and stays put for the same one', () => {
  const doc = new FakeDocument();
  const stock = textStock();
  const on = { pick: () => {}, type: () => {} };
  const pin = (/** @type {object} */ change) =>
    render(/** @type {any} */ (doc), stock, { ...initialState('en'), ...change }, on);
  const panel = /** @type {any} */ (doc.$('panel'));
  pin({ selected: CRATE });
  panel.scrollTop = 91;
  pin({ selected: CRATE, basis: 'vendor' });
  assert.equal(panel.scrollTop, 91, 'the same item');
  pin({ selected: POUCH });
  assert.equal(panel.scrollTop, 0, 'another item');
  panel.scrollTop = 91;
  pin({ selected: null });
  pin({ selected: POUCH });
  assert.equal(panel.scrollTop, 0, 'the same item, opened again');
});

test('ND5 the search does not read the text', () => {
  const hits = (/** @type {string} */ query) => draw({ query }).$('search-count').textContent;
  for (const word of ['slot', 'restores', 'behälter']) {
    assert.equal(hits(word), '0 of 8', word);
  }
  assert.equal(hits('pouch'), '1 of 8');
  assert.deepEqual(textOf(textStock().items[1], 'en'), [], 'Hops has none');
});

test('ND8 the footer links lagerbuch and the repository of the page', () => {
  const lines = {
    en: 'Vendor prices: Umbral Market item data. Counts and coin: lagerbuch snapshot of 12 Dec 2026, 12:16.',
    de: 'Händlerpreise: Gegenstandsdaten von Umbral Market. Anzahl und Münzen: lagerbuch-Stand vom 12. Dez. 2026, 12:16.',
  };
  const repo = { en: 'This page on GitHub', de: 'Diese Seite auf GitHub' };
  for (const lang of /** @type {const} */ (['en', 'de'])) {
    const doc = draw({ lang });
    assert.equal(doc.$('footer-sources').textContent, lines[lang]);
    const links = doc.$('footer-sources').tags('a');
    assert.equal(links.length, 1);
    assert.equal(links[0].textContent, 'lagerbuch');
    leadsTo(links[0], 'https://github.com/l5yth/lagerbuch');
    assert.equal(doc.$('repo-link').textContent, repo[lang]);
  }
});

test('ND8 a render that changes nothing in the footer keeps its link, and with it the focus', () => {
  const doc = new FakeDocument();
  const stock = textStock();
  const on = { pick: () => {}, type: () => {} };
  render(/** @type {any} */ (doc), stock, initialState('en'), on);
  const [link] = doc.$('footer-sources').tags('a');
  render(/** @type {any} */ (doc), stock, { ...initialState('en'), query: 'pouch' }, on);
  assert.equal(doc.$('footer-sources').tags('a')[0], link);
});

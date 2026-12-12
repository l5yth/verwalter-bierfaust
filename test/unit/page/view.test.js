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
 * @file Unit tests of the rendering against the DOM fakes: the checks D1 to
 * D14 as far as they need no browser, read with their amendments for the
 * redesign.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { initialState } from '../../../src/js/app.js';
import { byId, glyph, money, qualityClass } from '../../../src/js/dom.js';
import { STR } from '../../../src/js/i18n.js';
import { focusKey, refocus, render } from '../../../src/js/view.js';
import { FakeDocument, fixtureStock } from '../../helpers/dom.js';

// Dates print in the time zone of the acceptance checks.
process.env.TZ = 'Europe/Berlin';

/** Handlers that record what was chosen. */
function recorder() {
  /** @type {[string, unknown][]} */
  const calls = [];
  return {
    calls,
    on: {
      /** @param {number} id Item id. */
      pick: (id) => calls.push(['pick', id]),
      /** @param {string} type Type key. */
      type: (type) => calls.push(['type', type]),
    },
  };
}

/**
 * Render the fixture, or another stock, for some choices.
 *
 * @param {object} [change] Choices over the defaults.
 * @param {any} [stock] The stock.
 * @returns {{ doc: FakeDocument, calls: [string, unknown][], stock: any }} The result.
 */
function draw(change = {}, stock = fixtureStock()) {
  const doc = new FakeDocument();
  const { calls, on } = recorder();
  const state = { ...initialState('en'), ...change };
  render(/** @type {any} */ (doc), stock, state, on);
  return { doc, calls, stock };
}

/**
 * Ids of the bag tiles in order, greyed tiles included.
 *
 * @param {FakeDocument} doc The document.
 * @returns {number[]} The ids.
 */
function bagIds(doc) {
  return doc
    .$('bag')
    .all('item')
    .map((tile) => Number(tile.dataset.id));
}

/**
 * Ids of the tiles at full strength, then of the greyed ones.
 *
 * @param {FakeDocument} doc The document.
 * @returns {[number[], number[]]} The two lists, each in order.
 */
function strengths(doc) {
  const tiles = doc.$('bag').all('item');
  const ids = (/** @type {boolean} */ faded) =>
    tiles.filter((t) => t.classList.contains('faded') === faded).map((t) => Number(t.dataset.id));
  return [ids(false), ids(true)];
}

/** The bag order of the fixture by auction value. */
const BAG = [11084, 249399, 2770, 286979, 6522, 248704, 2589, 2318, 1179, 774, 4238, 4632];

test('D1 header, tiles and footer read as specified', () => {
  const { doc } = draw();
  assert.equal(doc.$('eyebrow').textContent, 'Temporary guild bank · Horde · RP ruleset');
  assert.equal(doc.$('title').textContent, 'Zum Goldenen Hahn');
  assert.equal(
    doc.$('deposit').textContent,
    'Kept by Verwalter Bierfaust in Orgrimmar. Deposit by in-game mail to that name.',
  );
  assert.ok(doc.$('banner').getAttribute('alt'));
  const tile = (/** @type {string} */ id) =>
    ['label', 'value', 'note'].map((part) => doc.$(`sum-${id}-${part}`).textContent);
  assert.deepEqual(tile('stock'), ['Stock', '12 items', '125 units']);
  assert.deepEqual(tile('auction'), ['Auction value', '5g 92s 40c', '10 of 12 items priced']);
  assert.deepEqual(tile('vendor'), ['Vendor value', '10s 62c', '9 of 12 items priced']);
  assert.deepEqual(tile('coin'), ['Coin', '6g 13s 40c', 'carried by the banker']);
  assert.ok(doc.$('sum-auction').classList.contains('active'));
  assert.ok(!doc.$('sum-vendor').classList.contains('active'));
  assert.equal(doc.$('vault-heading').textContent, 'The vault, one bag');
  assert.equal(doc.$('head-items').textContent, '12 items');
  assert.equal(doc.$('snapshot').textContent, 'Snapshot of 11 Dec 2026, 11:31');
  assert.equal(
    doc.$('footer-prices-text').textContent,
    'Auction prices: Horde auction house, EU, RP ruleset, scan of 11 Dec 2026, 12:00 CET.',
  );
  assert.equal(doc.$('umbral-link').textContent, 'Data by Umbral Market');
  assert.equal(
    doc.$('footer-sources').textContent,
    'Vendor prices: Umbral Market item data. Counts and coin: lagerbuch snapshot of 11 Dec 2026, 11:31.',
  );
  assert.equal(doc.$('compact-eyebrow').textContent, 'Temporary guild bank');
  assert.equal(doc.$('compact-auction').textContent, '5g 92s 40c');
  assert.equal(doc.$('compact-coin').textContent, '6g 13s 40c');
  assert.equal(doc.documentElement.lang, 'en');
  assert.equal(doc.title, 'Zum Goldenen Hahn, guild bank');
});

test('D2 defaults: bag, value, auction, all types, the head at rest, 12 tiles', () => {
  const { doc } = draw();
  for (const id of ['view-bag', 'basis-auction', 'lang-en']) {
    assert.equal(doc.$(id).getAttribute('aria-pressed'), 'true', id);
  }
  for (const id of ['view-list', 'basis-vendor', 'lang-de']) {
    assert.equal(doc.$(id).getAttribute('aria-pressed'), 'false', id);
  }
  assert.equal(doc.$('sort-select').value, 'value');
  assert.equal(doc.$('sort-face').textContent, 'Sort: Value');
  assert.equal(doc.$('type-select').value, 'all');
  assert.equal(doc.$('type-face').textContent, 'All types');
  assert.equal(doc.$('head-rest').hidden, false);
  assert.equal(doc.$('head-pin').hidden, true);
  assert.equal(doc.$('panel-body').hidden, true);
  assert.ok(!doc.$('panel').classList.contains('open'));
  const tiles = doc
    .$('bag')
    .children.map((t) => [
      Number(t.dataset.id),
      t.one('count')?.textContent ?? null,
      t.one('caption')?.textContent,
      t.one('slot')?.tags('img').length === 1,
      t.all('glyph').length === 1,
    ]);
  assert.deepEqual(tiles, [
    [11084, '3', '3g 39s', true, false],
    [249399, '4', '79s 92c', true, false],
    [2770, '51', '71s 40c', true, false],
    [286979, null, '40s', false, true],
    [6522, '13', '32s 50c', true, false],
    [248704, null, '14s 92c', true, false],
    [2589, '20', '6s', true, false],
    [2318, '9', '4s 5c', true, false],
    [1179, '10', '2s 10c', true, false],
    [774, '11', '1s 76c', true, false],
    [4238, null, 'n/a', true, false],
    [4632, null, 'n/a', false, true],
  ]);
  const ore = doc.$('bag').children[2];
  assert.equal(ore.one('icon')?.getAttribute('src'), 'icons/inv_ore_copper_01.jpg');
  assert.equal(ore.one('icon')?.getAttribute('alt'), '');
  assert.ok(ore.classList.contains('q1'));
  assert.ok(doc.$('bag').children[0].classList.contains('q3'));
  assert.ok(doc.$('bag').children[10].one('caption')?.classList.contains('none'));
  assert.deepEqual(strengths(doc), [BAG, []]);
  assert.equal(doc.$('bag').all('free').length, 0, 'no empty tile');
  assert.equal(doc.$('empty').hidden, true);
  assert.equal(doc.$('bag').hidden, false);
  assert.equal(doc.$('list-wrap').hidden, true);
});

test('D3 vendor basis marks the vendor tile and sorts the bag by vendor value', () => {
  const { doc } = draw({ basis: 'vendor' });
  assert.ok(doc.$('sum-vendor').classList.contains('active'));
  assert.ok(!doc.$('sum-auction').classList.contains('active'));
  assert.deepEqual(
    bagIds(doc),
    [2589, 2770, 774, 2318, 249399, 4238, 6522, 1179, 11084, 4632, 286979, 248704],
  );
  assert.deepEqual(
    bagIds(draw({ sort: 'count' }).doc),
    [2770, 2589, 6522, 774, 1179, 2318, 249399, 11084, 286979, 248704, 4238, 4632],
  );
  assert.equal(draw({ sort: 'count' }).doc.$('sort-face').textContent, 'Sort: Count');
});

test('D4 the type menu and the chips list each type with count and value', () => {
  const { doc, calls } = draw();
  const chips = doc
    .$('chips')
    .findAll((el) => el.dataset.type !== undefined)
    .map((b) => [
      b.dataset.type,
      b.one('type-label')?.textContent,
      b.one('type-count')?.textContent,
      b.one('type-value')?.textContent,
      b.getAttribute('aria-pressed'),
    ]);
  assert.deepEqual(chips, [
    ['all', 'All', '12', '5g 92s', 'true'],
    ['cloth', 'Cloth', '1', '6s', 'false'],
    ['leather', 'Leather', '1', '4s 5c', 'false'],
    ['herb', 'Herbs', '1', '79s 92c', 'false'],
    ['ore', 'Ore & Stone', '1', '71s 40c', 'false'],
    ['gem', 'Gems', '1', '1s 76c', 'false'],
    ['ench', 'Enchanting', '1', '3g 39s', 'false'],
    ['meat', 'Meat & Fish', '1', '32s 50c', 'false'],
    ['cons', 'Consumables', '1', '2s 10c', 'false'],
    ['gear', 'Gear', '1', '40s', 'false'],
    ['other', 'Other', '3', '14s 92c', 'false'],
  ]);
  assert.deepEqual(
    doc.$('type-select').children.map((o) => [o.getAttribute('value'), o.textContent]),
    [
      ['all', 'All (12) · 5g 92s'],
      ['cloth', 'Cloth (1) · 6s'],
      ['leather', 'Leather (1) · 4s 5c'],
      ['herb', 'Herbs (1) · 79s 92c'],
      ['ore', 'Ore & Stone (1) · 71s 40c'],
      ['gem', 'Gems (1) · 1s 76c'],
      ['ench', 'Enchanting (1) · 3g 39s'],
      ['meat', 'Meat & Fish (1) · 32s 50c'],
      ['cons', 'Consumables (1) · 2s 10c'],
      ['gear', 'Gear (1) · 40s'],
      ['other', 'Other (3) · 14s 92c'],
    ],
  );
  doc.$('chips').children[10].click();
  assert.deepEqual(calls, [['type', 'other']]);
  const other = draw({ type: 'other' }).doc;
  assert.deepEqual(strengths(other), [
    [248704, 4238, 4632],
    [11084, 249399, 2770, 286979, 6522, 2589, 2318, 1179, 774],
  ]);
  assert.equal(other.$('type-face').textContent, 'Other (3)');
  assert.ok(other.$('type-menu').classList.contains('chosen'));
  assert.equal(other.$('sum-stock-value').textContent, '12 items');
  assert.equal(other.$('sum-auction-value').textContent, '5g 92s 40c');
});

test('D5 a search without hits greys every tile and says so', () => {
  const { doc } = draw({ query: 'xyz' });
  assert.deepEqual(strengths(doc), [[], BAG]);
  assert.equal(doc.$('empty').hidden, false);
  assert.equal(doc.$('empty').textContent, 'Nothing in the vault matches.');
  assert.equal(doc.$('bag').hidden, false);
  assert.deepEqual(strengths(draw({ query: 'leinen', lang: 'de' }).doc)[0], [2589, 4238]);
  assert.deepEqual(strengths(draw({ query: 'leinen' }).doc)[0], [2589, 4238]);
});

test('D7 the list of the fixture: columns, rows, links and sums', () => {
  const { doc, calls } = draw({ view: 'list' });
  assert.deepEqual(bagIds(doc), []);
  assert.equal(doc.$('bag').hidden, true);
  assert.equal(doc.$('list-wrap').hidden, false);
  assert.deepEqual(
    doc.$('list-head').children.map((th) => th.textContent),
    ['Item', 'Type', 'Count', 'Auction each', 'Auction total', 'Vendor each', 'Vendor total'],
  );
  const rows = doc.$('list-body').children;
  assert.deepEqual(
    rows.map((tr) => Number(tr.dataset.id)),
    BAG,
  );
  for (const tr of rows) {
    const link = tr.children[0].tags('a')[0];
    assert.equal(
      link.getAttribute('href'),
      `https://umbralmarket.com/forever/item/${tr.dataset.id}?region=eu&set=D&faction=horde`,
    );
    assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(tr.getAttribute('tabindex'), '0');
  }
  assert.deepEqual(
    rows[2].children.map((cell) => cell.textContent),
    ['Copper Ore', 'Ore & Stone', '51', '1s 40c', '71s 40c', '5c', '2s 55c'],
  );
  assert.deepEqual(
    doc.$('list-sums').children.map((td) => td.textContent),
    ['12 of 12 items shown', '', '125', '', '5g 92s 40c', '', '10s 62c'],
  );
  assert.equal(doc.$('show-all').hidden, true);
  rows[2].click();
  assert.deepEqual(calls, [['pick', 2770]]);
  const chosen = draw({ view: 'list', selected: 2770 }).doc.$('list-body').children[2];
  assert.ok(chosen.classList.contains('chosen'));
  assert.equal(chosen.getAttribute('aria-current'), 'true');
});

test('D8 German texts, names and links', () => {
  const { doc } = draw({ lang: 'de', selected: 2770 });
  assert.equal(doc.documentElement.lang, 'de');
  assert.equal(doc.$('eyebrow').textContent, 'Vorläufige Gildenbank · Horde · RP-Regelwerk');
  assert.equal(
    doc.$('deposit').textContent,
    'Verwaltet von Verwalter Bierfaust in Orgrimmar. Einlagen per Ingame-Post an diesen Namen.',
  );
  assert.equal(doc.$('sum-stock-value').textContent, '12 Gegenstände');
  assert.equal(doc.$('sum-stock-note').textContent, '125 Stück');
  assert.equal(doc.$('sum-auction-label').textContent, 'Auktionswert');
  assert.equal(doc.$('sum-auction-value').textContent, '5g 92s 40k');
  assert.equal(doc.$('sum-auction-note').textContent, '10 von 12 Gegenständen bepreist');
  assert.equal(doc.$('sum-coin-label').textContent, 'Münzen');
  assert.equal(doc.$('sum-coin-value').textContent, '6g 13s 40k');
  assert.equal(doc.$('sum-coin-note').textContent, 'beim Bankier');
  assert.equal(doc.$('vault-heading').textContent, 'Der Tresor, ein Beutel');
  assert.equal(doc.$('snapshot').textContent, 'Stand vom 11. Dez. 2026, 11:31');
  assert.equal(
    doc.$('bag').children[0].getAttribute('aria-label'),
    'Großer gleißender Splitter, 3, 3g 39s 75k',
  );
  assert.equal(
    doc.$('footer-prices-text').textContent,
    'Auktionspreise: Auktionshaus der Horde, EU, RP-Regelwerk, Scan vom 11. Dez. 2026, 12:00 MEZ.',
  );
  assert.equal(doc.$('pin-name').textContent, 'Kupfererz');
  assert.equal(doc.$('pin-sub').textContent, 'Gewöhnlich · Erz & Stein · Copper Ore');
  assert.equal(
    doc.$('pin-wowhead').getAttribute('href'),
    'https://www.wowhead.com/forever/de/item=2770',
  );
  assert.equal(doc.$('panel-name').textContent, 'Kupfererz');
  assert.equal(doc.$('lang-de').getAttribute('aria-pressed'), 'true');
  assert.equal(doc.$('sort-face').textContent, 'Sortierung: Wert');
  assert.equal(doc.$('type-face').textContent, 'Alle Arten');
  assert.equal(doc.title, 'Zum Goldenen Hahn, Gildenbank');
});

test('D10 the sheet of the narrow layout opens while an item is pinned', () => {
  const { doc } = draw({ selected: 2770 });
  assert.equal(doc.$('panel-body').hidden, false);
  assert.ok(doc.$('panel').classList.contains('open'));
  const name = doc.$('panel-name');
  assert.equal(name.textContent, 'Copper Ore');
  assert.equal(
    name.getAttribute('href'),
    'https://umbralmarket.com/forever/item/2770?region=eu&set=D&faction=horde',
  );
  assert.equal(name.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(doc.$('panel-sub').textContent, 'Common · Ore & Stone · Kupfererz');
  assert.equal(doc.$('panel-count').textContent, '51');
  assert.equal(doc.$('panel-where').textContent, 'Bank 51');
  assert.equal(doc.requested.has('panel-id'), false, 'no Item row');
  assert.equal(doc.$('panel-auction-each').textContent, '1s 40c');
  assert.equal(doc.$('panel-auction-total').textContent, '71s 40c');
  assert.equal(doc.$('panel-auction').dataset.chosen, 'true');
  assert.equal(doc.$('panel-vendor').dataset.chosen, 'false');
  assert.equal(doc.$('panel-vendor-each').textContent, '5c');
  assert.equal(doc.$('panel-vendor-total').textContent, '2s 55c');
  assert.equal(doc.$('panel-wowhead-label').textContent, 'Open on Wowhead');
  const wowhead = doc.$('panel-wowhead');
  assert.equal(wowhead.getAttribute('href'), 'https://www.wowhead.com/forever/item=2770');
  assert.equal(wowhead.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(wowhead.getAttribute('target'), '_blank');
  assert.equal(doc.$('panel-umbral-label').textContent, 'Open on Umbral Market');
  assert.equal(doc.$('panel-umbral').getAttribute('href'), name.getAttribute('href'));
  assert.equal(doc.$('panel-close-label').textContent, 'Close');
  assert.equal(doc.$('bag').children[2].getAttribute('aria-pressed'), 'true');
  assert.equal(doc.$('bag').children[0].getAttribute('aria-pressed'), 'false');
  assert.equal(doc.$('panel-picture').children[0].tags('img').length, 1);
  const box = draw({ selected: 4632, basis: 'vendor' }).doc;
  assert.deepEqual(
    ['auction-each', 'auction-total', 'vendor-each', 'vendor-total'].map(
      (id) => box.$(`panel-${id}`).textContent,
    ),
    ['n/a', 'n/a', 'n/a', 'n/a'],
  );
  assert.equal(box.$('panel-vendor').dataset.chosen, 'true');
  assert.equal(box.$('panel-picture').children[0].all('glyph').length, 1);
  assert.equal(draw({ selected: 774 }).doc.$('panel-where').textContent, 'Bank 10 · Bags 1');
});

test('D11 an empty vault says so and totals read zero', () => {
  const stock = { ...fixtureStock(), items: [], coin: 92 };
  const { doc } = draw({}, stock);
  assert.deepEqual(bagIds(doc), []);
  assert.equal(doc.$('bag').hidden, true);
  assert.equal(doc.$('empty').hidden, false);
  assert.equal(
    doc.$('empty').textContent,
    'The vault is empty. Mail items to Verwalter Bierfaust to stock it.',
  );
  assert.equal(doc.$('sum-stock-value').textContent, '0 items');
  assert.equal(doc.$('sum-stock-note').textContent, '0 units');
  assert.equal(doc.$('sum-auction-value').textContent, '0c');
  assert.equal(doc.$('sum-auction-note').textContent, '0 of 0 items priced');
  assert.equal(doc.$('sum-vendor-value').textContent, '0c');
  assert.equal(doc.$('sum-coin-value').textContent, '92c');
  assert.equal(doc.$('head-items').textContent, '0 items');
});

test('D14 each tile is named <name>, <count>, <total>; menus and fields have names', () => {
  const { doc, calls } = draw();
  const label = (/** @type {number} */ i) => doc.$('bag').children[i].getAttribute('aria-label');
  assert.equal(label(2), 'Copper Ore, 51, 71s 40c');
  assert.equal(label(11), 'Ornate Bronze Lockbox, 1, n/a');
  doc.$('bag').children[2].click();
  assert.deepEqual(calls, [['pick', 2770]]);
  assert.equal(
    doc.$('search').getAttribute('aria-label'),
    'Search items by English or German name, type, quality or item ID',
  );
  assert.equal(doc.$('search').getAttribute('placeholder'), 'Search: name, type, quality');
  assert.equal(doc.$('type-select').getAttribute('aria-label'), 'Type');
  assert.equal(doc.$('sort-select').getAttribute('aria-label'), 'Sort');
  assert.equal(doc.$('langs').getAttribute('aria-label'), 'Language');
});

test('an icon that does not load gives way to the glyph', () => {
  const { doc } = draw();
  const slot = /** @type {any} */ (doc.$('bag').children[2].one('slot'));
  slot.one('icon').dispatch('error');
  assert.equal(slot.tags('img').length, 0);
  assert.equal(slot.all('glyph').length, 1);
  assert.equal(slot.one('count').textContent, '51');
});

test('unknown factions, rulesets, types and qualities fall back to raw values', () => {
  const stock = fixtureStock();
  stock.faction = 'Neutral';
  stock.prices.faction = 'Neutral';
  stock.prices.ruleset = 'seasonal';
  stock.items = [{ ...stock.items[4], type: 'mount', quality: 7, where: { bank: 51 } }];
  const { doc } = draw({ selected: stock.items[0].id, view: 'list' }, stock);
  assert.equal(doc.$('eyebrow').textContent, 'Temporary guild bank · Neutral · seasonal');
  assert.match(
    doc.$('footer-prices-text').textContent,
    /^Auction prices: Neutral auction house, EU, seasonal,/,
  );
  assert.equal(doc.$('panel-sub').textContent, 'Legendary · mount · Kupfererz');
  assert.equal(doc.$('pin-sub').textContent, 'Legendary · mount · Kupfererz');
  assert.equal(doc.$('list-body').children[0].children[1].textContent, 'mount');
  assert.equal(qualityClass(7), 'q5');
  assert.equal(qualityClass(-1), 'q0');
  assert.equal(qualityClass(2), 'q2');
});

test('money fills an element with coloured parts', () => {
  const doc = new FakeDocument();
  const target = doc.$('x');
  money(/** @type {any} */ (doc), /** @type {any} */ (target), 59240, STR.en);
  assert.equal(target.textContent, '5g 92s 40c');
  assert.deepEqual(
    target.children.map((c) => c.className),
    ['m-g', 'm-s', 'm-c'],
  );
  money(/** @type {any} */ (doc), /** @type {any} */ (target), null, STR.de);
  assert.equal(target.textContent, 'k. A.');
  assert.equal(target.children[0].className, 'm-na');
});

test('glyph draws an area and lines', () => {
  const doc = new FakeDocument();
  const svg = /** @type {any} */ (glyph(/** @type {any} */ (doc), 'ore'));
  assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(svg.getAttribute('aria-hidden'), 'true');
  assert.deepEqual(
    svg.children.map((/** @type {any} */ p) => p.className),
    ['glyph-area', 'glyph-line'],
  );
});

test('byId fails loudly on a missing element', () => {
  const doc = new FakeDocument();
  doc.missing.add('bag');
  assert.throws(() => byId(/** @type {any} */ (doc), 'bag'), /#bag is missing/);
});

test('focus keys bring focus back to a rebuilt tile', () => {
  const { doc } = draw();
  assert.equal(focusKey(/** @type {any} */ (doc)), null);
  doc.$('bag').children[2].focus();
  const key = focusKey(/** @type {any} */ (doc));
  assert.equal(key, 'bag:2770-0');
  render(/** @type {any} */ (doc), fixtureStock(), initialState('en'), recorder().on);
  assert.notEqual(doc.activeElement, doc.$('bag').children[2]);
  refocus(/** @type {any} */ (doc), key);
  assert.equal(doc.activeElement, doc.$('bag').children[2]);
  refocus(/** @type {any} */ (doc), 'bag:1-0');
  assert.equal(doc.activeElement, doc.$('bag').children[2]);
  refocus(/** @type {any} */ (doc), 'chips:other');
  assert.equal(doc.activeElement.dataset.type, 'other');
  refocus(/** @type {any} */ (doc), null);
  assert.equal(doc.activeElement.dataset.type, 'other');
});

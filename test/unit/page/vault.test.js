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
 * @file Unit tests of the vault against the DOM fakes: the head line at rest
 * and pinned, the search field, the type and sort menus, greyed, stack and
 * empty tiles, and the list of matches.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { initialState } from '../../../src/js/app.js';
import { STR } from '../../../src/js/i18n.js';
import { eachPart, freeText, subLine } from '../../../src/js/vault.js';
import { render } from '../../../src/js/view.js';
import { FakeDocument, fixtureStock } from '../../helpers/dom.js';

// Dates print in the time zone of the acceptance checks.
process.env.TZ = 'Europe/Berlin';

/**
 * A fresh copy of the stock with empty slots and stacks.
 *
 * @returns {any} The stock.
 */
function slotsStock() {
  return JSON.parse(
    readFileSync(new URL('../../fixtures/expected-stock-slots.json', import.meta.url), 'utf8'),
  );
}

/**
 * Render a stock for some choices.
 *
 * @param {object} [change] Choices over the defaults.
 * @param {any} [stock] The stock; the fixture when left out.
 * @param {boolean} [wide] Whether the wide layout is shown; it is when left out.
 * @returns {{ doc: FakeDocument, picks: number[] }} The page and the items picked.
 */
function draw(change = {}, stock = fixtureStock(), wide = true) {
  const doc = new FakeDocument();
  /** @type {number[]} */
  const picks = [];
  const on = { pick: (/** @type {number} */ id) => picks.push(id), type: () => {} };
  render(/** @type {any} */ (doc), stock, { ...initialState('en'), ...change }, on, wide);
  return { doc, picks };
}

test('RD7 the narrow field reads "Search"; the wide one names what it searches', () => {
  const narrow = draw({}, fixtureStock(), false).doc;
  assert.equal(narrow.$('search').getAttribute('placeholder'), 'Search');
  const de = draw({ lang: 'de' }, fixtureStock(), false).doc;
  assert.equal(de.$('search').getAttribute('placeholder'), 'Suchen');
  assert.equal(draw().doc.$('search').getAttribute('placeholder'), 'Search: name, type, quality');
});

test('RD7 the match line counts matches while a filter is on, and says when none does', () => {
  const rest = draw().doc;
  assert.equal(rest.$('match-line').hidden, true);
  const some = draw({ query: 'uncommon' }).doc;
  assert.equal(some.$('match-line').hidden, false);
  assert.equal(some.$('match-line').textContent, '4 of 12 match');
  assert.ok(!some.$('match-line').classList.contains('zero'));
  assert.equal(draw({ query: 'gross' }).doc.$('match-line').textContent, '1 of 12 matches');
  const none = draw({ query: 'zzzz' }).doc;
  assert.equal(none.$('match-line').textContent, '0 of 12 match · Nothing in the vault matches.');
  assert.ok(none.$('match-line').classList.contains('zero'));
  assert.ok(none.$('empty').classList.contains('nomatch'), 'the wide notice yields to it');
  assert.equal(
    draw({ query: 'uncommon', lang: 'de' }).doc.$('match-line').textContent,
    '4 von 12 passen',
  );
  assert.equal(draw({ type: 'other' }).doc.$('match-line').textContent, '3 of 12 match');
  const vacant = draw({}, { ...fixtureStock(), items: [] }).doc;
  assert.ok(!vacant.$('empty').classList.contains('nomatch'), 'an empty vault keeps its notice');
});

test('RD6 the narrow line under the bag names the free slots, in the bag only', () => {
  const { doc } = draw({}, slotsStock(), false);
  assert.equal(doc.$('free-line').hidden, false);
  assert.equal(doc.$('free-line').textContent, '34 slots free');
  assert.equal(draw({ view: 'list' }, slotsStock()).doc.$('free-line').hidden, true);
  assert.equal(draw().doc.$('free-line').hidden, true, 'no field, no line');
  assert.equal(draw({ lang: 'de' }, slotsStock()).doc.$('free-line').textContent, '34 Plätze frei');
});

test('RD1 the head at rest names the items and, when counted, the free slots', () => {
  assert.equal(draw().doc.$('head-items').textContent, '12 items');
  const { doc } = draw({}, slotsStock());
  assert.equal(doc.$('head-items').textContent, '12 items · 34 slots free');
  assert.equal(doc.$('sum-stock-note').textContent, '125 units · 34 slots free');
  assert.equal(doc.$('vault-head').classList.contains('pinned'), false);
  const de = draw({ lang: 'de' }, slotsStock()).doc;
  assert.equal(de.$('head-items').textContent, '12 Gegenstände · 34 Plätze frei');
  assert.equal(de.$('sum-stock-note').textContent, '125 Stück · 34 Plätze frei');
});

test('RD1 one free slot and one item read in the singular', () => {
  const stock = { ...fixtureStock(), emptySlots: 1 };
  stock.items = stock.items.slice(0, 1);
  assert.equal(draw({}, stock).doc.$('head-items').textContent, '1 item · 1 slot free');
  assert.equal(
    draw({ lang: 'de' }, stock).doc.$('head-items').textContent,
    '1 Gegenstand · 1 Platz frei',
  );
  assert.equal(freeText(stock, STR.en), '1 slot free');
  assert.equal(freeText(fixtureStock(), STR.en), null);
  assert.equal(freeText({ ...fixtureStock(), emptySlots: 0 }, STR.de), '0 Plätze frei');
});

test('RD2 the pinned head names the item, its count, place, prices and links', () => {
  const { doc } = draw({ selected: 2770 });
  assert.ok(doc.$('vault-head').classList.contains('pinned'));
  assert.equal(doc.$('head-rest').hidden, true);
  assert.equal(doc.$('head-pin').hidden, false);
  const name = doc.$('pin-name');
  assert.equal(name.textContent, 'Copper Ore');
  assert.ok(name.classList.contains('q1'));
  assert.equal(
    name.getAttribute('href'),
    'https://umbralmarket.com/forever/item/2770?region=eu&set=D&faction=horde',
  );
  assert.equal(name.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(doc.$('pin-sub').textContent, 'Common · Ore & Stone · Kupfererz');
  assert.equal(doc.$('pin-count-label').textContent, 'Count');
  assert.equal(doc.$('pin-count').textContent, '51');
  assert.equal(doc.$('pin-place').textContent, ' · Bank');
  assert.equal(doc.$('pin-auction-label').textContent, 'Auction');
  assert.equal(doc.$('pin-auction-total').textContent, '71s 40c');
  assert.equal(doc.$('pin-auction-each').textContent, ' · 1s 40c each');
  assert.ok(doc.$('pin-auction').classList.contains('chosen'));
  assert.equal(doc.$('pin-vendor-total').textContent, '2s 55c');
  assert.equal(doc.$('pin-vendor-each').textContent, ' · 5c each');
  assert.ok(!doc.$('pin-vendor').classList.contains('chosen'));
  const wowhead = doc.$('pin-wowhead');
  assert.equal(wowhead.getAttribute('href'), 'https://www.wowhead.com/forever/item=2770');
  assert.equal(wowhead.getAttribute('aria-label'), 'Open on Wowhead');
  assert.equal(wowhead.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(doc.$('pin-release').getAttribute('aria-label'), 'Release the item');
  assert.equal(doc.$('pin-picture').children[0].tags('img').length, 1);
  assert.ok(doc.$('pin-picture').children[0].classList.contains('hslot'));
});

test('RD2 place, each and the chosen basis follow the item and the choices', () => {
  const place = (/** @type {number} */ id) => draw({ selected: id }).doc.$('pin-place').textContent;
  assert.equal(place(774), ' · Bank 10 · Bags 1');
  assert.equal(place(2589), ' · Mail 15 · Void storage 5');
  assert.equal(place(2318), ' · On auction');
  const shard = draw({ selected: 11084 }).doc;
  assert.ok(shard.$('pin-name').classList.contains('q3'));
  assert.equal(shard.$('pin-auction-total').textContent, '3g 39s 75c');
  assert.equal(shard.$('pin-auction-each').textContent, ' · 1g 13s 25c each');
  const gloves = draw({ selected: 286979 }).doc;
  assert.equal(gloves.$('pin-auction-total').textContent, '40s');
  assert.equal(gloves.$('pin-auction-each').textContent, '');
  assert.equal(gloves.$('pin-vendor-total').textContent, 'n/a');
  const box = draw({ selected: 4632, basis: 'vendor' }).doc;
  assert.equal(box.$('pin-sub').textContent, 'Uncommon · Other');
  assert.equal(box.$('pin-auction-total').textContent, 'n/a');
  assert.ok(box.$('pin-vendor').classList.contains('chosen'));
  assert.ok(!box.$('pin-auction').classList.contains('chosen'));
  const de = draw({ selected: 2770, lang: 'de' }).doc;
  assert.equal(de.$('pin-auction-each').textContent, ' · 1s 40k je Stück');
  assert.equal(de.$('pin-release').getAttribute('aria-label'), 'Gegenstand lösen');
  assert.equal(de.$('pin-wowhead').getAttribute('aria-label'), 'Auf Wowhead öffnen');
  assert.equal(eachPart(140, 1, STR.en), '');
  assert.equal(eachPart(null, 5, STR.en), '');
  assert.equal(
    subLine(fixtureStock().items[0], 'de', STR.de),
    'Ungewöhnlich · Edelsteine · Malachite',
  );
});

test('RD2 a render that changes nothing in the pinned head leaves it alone', () => {
  const doc = new FakeDocument();
  const stock = fixtureStock();
  const on = { pick: () => {}, type: () => {} };
  const state = { ...initialState('en'), selected: 2770 };
  render(/** @type {any} */ (doc), stock, state, on);
  const picture = doc.$('pin-picture').children[0];
  render(/** @type {any} */ (doc), stock, { ...state, query: 'copper' }, on);
  assert.equal(doc.$('pin-picture').children[0], picture, 'the same picture element');
  render(/** @type {any} */ (doc), stock, { ...state, basis: 'vendor' }, on);
  assert.notEqual(doc.$('pin-picture').children[0], picture, 'rebuilt for a new basis');
  const place = { ...stock.items[0], id: 9, where: {} };
  const nowhere = draw({ selected: 9 }, { ...stock, items: [place] }).doc;
  assert.equal(nowhere.$('pin-place').textContent, '');
});

test('RD3 the field counts matches while a filter is on, and offers to clear', () => {
  const rest = draw().doc;
  assert.equal(rest.$('search-count').hidden, true);
  assert.equal(rest.$('search-clear').hidden, true);
  assert.ok(!rest.$('search-box').classList.contains('filtering'));
  const hit = draw({ query: 'uncommon' }).doc;
  assert.equal(hit.$('search-count').hidden, false);
  assert.equal(hit.$('search-count').textContent, '4 of 12');
  assert.ok(!hit.$('search-count').classList.contains('zero'));
  assert.equal(hit.$('search-clear').hidden, false);
  assert.equal(hit.$('search-clear').getAttribute('aria-label'), 'Clear the search');
  assert.ok(hit.$('search-box').classList.contains('filtering'));
  assert.equal(hit.$('search').value, 'uncommon');
  const none = draw({ query: 'zzzz' }).doc;
  assert.equal(none.$('search-count').textContent, '0 of 12');
  assert.ok(none.$('search-count').classList.contains('zero'));
  assert.equal(none.$('empty').hidden, false);
  assert.equal(none.$('empty').textContent, 'Nothing in the vault matches.');
  assert.equal(none.$('bag').all('faded').length, 12);
  const typed = draw({ type: 'other' }).doc;
  assert.equal(typed.$('search-count').textContent, '3 of 12');
  assert.equal(typed.$('search-clear').hidden, true);
  assert.equal(draw({ query: 'Linen', lang: 'de' }).doc.$('search-count').textContent, '2 von 12');
  assert.equal(
    draw({ lang: 'de' }).doc.$('search').getAttribute('placeholder'),
    'Suche: Name, Art, Qualität',
  );
});

test('RD3 greyed tiles follow the matches and stay clickable', () => {
  const { doc, picks } = draw({ query: 'uncommon' });
  const tiles = doc.$('bag').all('item');
  assert.deepEqual(
    tiles.map((t) => [Number(t.dataset.id), t.classList.contains('faded')]),
    [
      [249399, false],
      [248704, false],
      [774, false],
      [4632, false],
      [11084, true],
      [2770, true],
      [286979, true],
      [6522, true],
      [2589, true],
      [2318, true],
      [1179, true],
      [4238, true],
    ],
  );
  tiles[5].click();
  assert.deepEqual(picks, [2770]);
});

test('RD3 the list shows the matches only, summed, and how many of the stock', () => {
  const { doc } = draw({ view: 'list', query: 'linen' });
  assert.deepEqual(
    doc.$('list-body').children.map((tr) => Number(tr.dataset.id)),
    [2589, 4238],
  );
  assert.deepEqual(
    doc.$('list-sums').children.map((td) => td.textContent),
    ['2 of 12 items shown', '', '21', '', '6s', '', '3s 22c'],
  );
  const none = draw({ view: 'list', query: 'zzzz' }).doc;
  assert.equal(none.$('list-wrap').hidden, true);
  assert.equal(none.$('empty').hidden, false);
  assert.equal(none.$('bag').hidden, true);
});

test('RD3 a list row pins on Enter or Space, not on keys from its link', () => {
  const { doc, picks } = draw({ view: 'list' });
  const row = doc.$('list-body').children[9];
  const enter = row.dispatch('keydown', { key: 'Enter' });
  assert.ok(enter.defaultPrevented);
  row.dispatch('keydown', { key: ' ' });
  row.dispatch('keydown', { key: 'a' });
  const link = row.children[0].tags('a')[0];
  row.dispatch('keydown', { key: 'Enter', target: link });
  assert.deepEqual(picks, [774, 774]);
  const click = link.dispatch('click');
  assert.ok(click.propagationStopped, 'a click on the link does not pin the row');
});

test('RD4 the menus: faces, options by basis and the chosen type', () => {
  const vendor = draw({ basis: 'vendor' }).doc;
  assert.deepEqual(
    vendor.$('type-select').children.map((o) => o.textContent),
    [
      'All (12) · 10s 62c',
      'Cloth (1) · 2s 60c',
      'Leather (1) · 1s 35c',
      'Herbs (1) · 1s 20c',
      'Ore & Stone (1) · 2s 55c',
      'Gems (1) · 1s 65c',
      'Enchanting (1) · 3c',
      'Meat & Fish (1) · 52c',
      'Consumables (1) · 10c',
      'Gear (1) · n/a',
      'Other (3) · 62c',
    ],
  );
  const sorts = draw().doc.$('sort-select').children;
  assert.deepEqual(
    sorts.map((o) => [o.getAttribute('value'), o.textContent]),
    [
      ['value', 'Value'],
      ['count', 'Count'],
      ['name', 'Name'],
      ['quality', 'Quality'],
    ],
  );
  assert.equal(draw({ sort: 'quality' }).doc.$('sort-face').textContent, 'Sort: Quality');
  assert.equal(draw({ sort: 'name' }).doc.$('sort-select').value, 'name');
  assert.equal(draw({ type: 'leather' }).doc.$('type-face').textContent, 'Leather (1)');
  const empty = draw({}, { ...fixtureStock(), items: [] }).doc;
  assert.deepEqual(
    empty.$('type-select').children.map((o) => o.textContent),
    ['All (0) · n/a'],
  );
  assert.equal(empty.$('chips').children.length, 1);
});

test('RD4 options are rebuilt only when they change', () => {
  const doc = new FakeDocument();
  const stock = fixtureStock();
  const on = { pick: () => {}, type: () => {} };
  render(/** @type {any} */ (doc), stock, initialState('en'), on);
  const first = doc.$('type-select').children[0];
  render(/** @type {any} */ (doc), stock, { ...initialState('en'), query: 'ore' }, on);
  assert.equal(doc.$('type-select').children[0], first);
  render(/** @type {any} */ (doc), stock, { ...initialState('en'), basis: 'vendor' }, on);
  assert.notEqual(doc.$('type-select').children[0], first);
});

test('RD6 one tile per stack with its count, value and name; then the free slots', () => {
  const { doc, picks } = draw({}, slotsStock());
  const tiles = doc.$('bag').all('item');
  assert.deepEqual(
    tiles.map((t) => [
      Number(t.dataset.id),
      t.one('count')?.textContent ?? null,
      t.one('caption')?.textContent,
      t.getAttribute('aria-label'),
    ]),
    [
      [11084, '3', '3g 39s', 'Large Glimmering Shard, 3, 3g 39s 75c'],
      [249399, '4', '79s 92c', 'Frilled Lichen, 4, 79s 92c'],
      [2770, '20', '28s', 'Copper Ore, 20, 28s'],
      [2770, '20', '28s', 'Copper Ore, 20, 28s'],
      [2770, '11', '15s 40c', 'Copper Ore, 11, 15s 40c'],
      [286979, null, '40s', "Rotmender's Gloves, 1, 40s"],
      [6522, '13', '32s 50c', 'Deviate Fish, 13, 32s 50c'],
      [248704, null, '14s 92c', 'Waylaid Crate: Apprentice Parts, 1, 14s 92c'],
      [2589, '10', '3s', 'Linen Cloth, 10, 3s'],
      [2589, '5', '1s 50c', 'Linen Cloth, 5, 1s 50c'],
      [2589, '5', '1s 50c', 'Linen Cloth, 5, 1s 50c'],
      [2318, '9', '4s 5c', 'Light Leather, 9, 4s 5c'],
      [1179, '10', '2s 10c', 'Ice Cold Milk, 10, 2s 10c'],
      [774, '10', '1s 60c', 'Malachite, 10, 1s 60c'],
      [774, null, '16c', 'Malachite, 1, 16c'],
      [4238, null, 'n/a', 'Linen Bag, 1, n/a'],
      [4632, null, 'n/a', 'Ornate Bronze Lockbox, 1, n/a'],
    ],
  );
  assert.deepEqual(
    tiles.slice(2, 5).map((t) => t.dataset.key),
    ['bag:2770-0', 'bag:2770-1', 'bag:2770-2'],
  );
  const free = doc.$('bag').all('free');
  assert.equal(free.length, 34);
  assert.equal(doc.$('bag').children.at(-1), free.at(-1), 'free slots come last');
  assert.ok(free.every((f) => f.getAttribute('aria-hidden') === 'true'));
  assert.ok(free.every((f) => f.tagName === 'SPAN' && f.children.length === 0));
  tiles[3].click();
  assert.deepEqual(picks, [2770]);
  const pinned = draw({ selected: 2770 }, slotsStock()).doc.$('bag').all('item');
  assert.deepEqual(pinned.map((t) => t.getAttribute('aria-pressed')).slice(1, 6), [
    'false',
    'true',
    'true',
    'true',
    'false',
  ]);
  assert.equal(draw({ view: 'list' }, slotsStock()).doc.$('bag').all('free').length, 0);
});

test('RD6 an empty vault with free slots shows its notice before them', () => {
  const stock = { ...fixtureStock(), items: [], emptySlots: 3 };
  const { doc } = draw({}, stock);
  assert.equal(doc.$('empty').hidden, false);
  assert.equal(
    doc.$('empty').textContent,
    'The vault is empty. Mail items to Verwalter Bierfaust to stock it.',
  );
  assert.equal(doc.$('bag').hidden, false);
  assert.equal(doc.$('bag').all('free').length, 3);
  assert.equal(doc.$('bag').all('item').length, 0);
  const html = readFileSync(new URL('../../../src/index.html', import.meta.url), 'utf8');
  assert.ok(
    html.indexOf('id="empty"') < html.indexOf('id="bag"'),
    'the notice comes before the bag and its empty tiles',
  );
});

test('D14 a stack tile is named by its stack: name, stack count, stack value', () => {
  const tiles = draw({}, slotsStock()).doc.$('bag').all('item');
  assert.deepEqual(
    tiles.filter((t) => t.dataset.id === '2770').map((t) => t.getAttribute('aria-label')),
    ['Copper Ore, 20, 28s', 'Copper Ore, 20, 28s', 'Copper Ore, 11, 15s 40c'],
  );
  assert.ok(tiles.every((t) => t.tagName === 'BUTTON' && t.getAttribute('type') === 'button'));
});

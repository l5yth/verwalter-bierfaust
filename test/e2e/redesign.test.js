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
 * End-to-end checks of the redesign, RD1 to RD9: the sites `fixture`,
 * `slots` (the fixture snapshot with free slots and stacks) and `real`, in
 * headless Chromium with the time zone Europe/Berlin. The sites and the
 * browser start with the first test that needs them, so a run that selects
 * none of these tests starts nothing.
 *
 * @module test/e2e/redesign
 */

import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, test } from 'node:test';
import {
  buildSite,
  findBrowser,
  launchBrowser,
  makeTemp,
  NO_BROWSER,
  REPO,
  serveSite,
} from './harness.js';

/** @typedef {import('./harness.js').Browser} Browser */
/** @typedef {import('./harness.js').Page} Page */
/** @typedef {import('./harness.js').Site} Site */
/** @typedef {import('./harness.js').PageOptions} PageOptions */

/**
 * The running sites and browser.
 *
 * @typedef {object} World
 * @property {Browser} browser The browser.
 * @property {Record<string, Site>} sites The sites by name.
 * @property {string} temp Folder of the built sites.
 */

/** The browser found on `PATH`, or `null`. */
const browserPath = findBrowser(process.env.PATH ?? '');

/** Skip reason when no browser is found; `false` when one is. */
const skip = browserPath === null ? NO_BROWSER : false;

/** Gold of the chosen basis, a pinned tile, a chosen type and a filtering field. */
const GOLD = 'rgb(230, 180, 80)';

/** The count's colour when nothing matches. */
const ORANGE = 'rgb(238, 123, 74)';

/** The bag order of the fixture by auction value. */
const BAG = [11084, 249399, 2770, 286979, 6522, 248704, 2589, 2318, 1179, 774, 4238, 4632];

/** Snapshots of the three sites, below the repository. */
const SNAPSHOTS = {
  fixture: 'test/fixtures/acceptance/inventory.json',
  slots: 'test/fixtures/acceptance/inventory-slots.json',
  real: 'test/fixtures/real-2026-12-11/inventory.json',
};

/** @type {Promise<World> | undefined} */
let started;

/** @type {{ origin: string, url: string }[]} Every request any page made, with its site. */
const seen = [];

/**
 * The sites and the browser, built and started on first use.
 *
 * @returns {Promise<World>} The running world.
 */
function world() {
  started ??= (async () => {
    const temp = await makeTemp('bierfaust-redesign-');
    /** @type {Record<string, Site>} */
    const sites = {};
    for (const [name, snapshot] of Object.entries(SNAPSHOTS)) {
      buildSite(join(REPO, snapshot), join(temp, name));
      sites[name] = await serveSite(join(temp, name));
    }
    const browser = await launchBrowser(/** @type {string} */ (browserPath));
    return { browser, sites, temp };
  })();
  return started;
}

after(async () => {
  if (started === undefined) {
    return;
  }
  const { browser, sites, temp } = await started;
  await browser.close();
  for (const site of Object.values(sites)) {
    await site.close();
  }
  await rm(temp, { recursive: true, force: true });
});

/**
 * Open a site in a fresh tab, run checks on it, and close it again, keeping
 * the requests it made for RD9.
 *
 * @param {string} name `fixture`, `slots` or `real`.
 * @param {Omit<PageOptions, 'url'>} options Viewport and language.
 * @param {(page: Page) => Promise<void>} checks The checks.
 * @returns {Promise<void>} Resolves when the checks pass.
 */
async function withPage(name, options, checks) {
  const { browser, sites } = await world();
  const site = sites[name];
  const page = await browser.newPage({ url: site.url, ...options });
  try {
    await checks(page);
  } finally {
    seen.push(...page.requests.map((url) => ({ origin: site.origin, url })));
    await page.close();
  }
}

/**
 * Selector of the first bag tile of an item.
 *
 * @param {number} id Item id.
 * @returns {string} The selector.
 */
function tile(id) {
  return `#bag .item[data-id="${id}"]`;
}

/**
 * Ids of the bag's tiles at full strength, then of the greyed ones.
 *
 * @param {Page} page The page.
 * @returns {Promise<[number[], number[]]>} The two lists, each in order.
 */
function strengths(page) {
  return page.evaluate(
    `(() => { const tiles = [...document.querySelectorAll('#bag .item')]; const ids = (f) => tiles.filter((t) => t.classList.contains('faded') === f).map((t) => Number(t.dataset.id)); return [ids(false), ids(true)]; })()`,
  );
}

/**
 * Assert that some items lead the bag at full strength and the rest follow
 * greyed, both in the fixture's bag order by auction value.
 *
 * @param {Page} page The page.
 * @param {number[]} matches Ids of the matches, in order.
 * @param {string} [what] What is checked, for the messages.
 * @returns {Promise<void>} Resolves when the bag is so.
 */
async function matchesFirst(page, matches, what = '') {
  const rest = BAG.filter((id) => !matches.includes(id));
  assert.deepEqual(await page.bagIds(), [...matches, ...rest], `${what} the matches lead`);
  assert.deepEqual(await strengths(page), [matches, rest], `${what} the rest is greyed`);
}

/**
 * The text of an element exactly as written, leading spaces included.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector.
 * @returns {Promise<string | null>} The text, or `null` when absent.
 */
function raw(page, selector) {
  return page.evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? null`);
}

/**
 * The ring colour of a bag tile: its slot's top border.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector of the tile.
 * @returns {Promise<string>} The computed colour.
 */
function ring(page, selector) {
  return page.evaluate(
    `getComputedStyle(document.querySelector(${JSON.stringify(selector)}).querySelector('.slot')).borderTopColor`,
  );
}

/**
 * The rendered height of an element.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector.
 * @returns {Promise<number>} Its height in CSS pixels.
 */
function height(page, selector) {
  return page.evaluate(
    `document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().height`,
  );
}

/**
 * Item ids of the list's rows, in order.
 *
 * @param {Page} page The page.
 * @returns {Promise<number[]>} The ids.
 */
function rowIds(page) {
  return page.evaluate(
    `[...document.querySelectorAll('#list tbody tr[data-id]')].map((tr) => Number(tr.dataset.id))`,
  );
}

/**
 * Texts of a menu's options.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector of the `select`.
 * @returns {Promise<string[]>} The texts, in order.
 */
function options(page, selector) {
  return page.evaluate(
    `[...document.querySelectorAll(${JSON.stringify(`${selector} option`)})].map((o) => o.textContent)`,
  );
}

test('RD1 the vault at rest', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    assert.equal(await page.text('#vault-heading'), 'The vault, one bag');
    assert.equal(await page.text('#head-items'), '12 items');
    assert.equal(await page.text('#snapshot'), 'Snapshot of 11 Dec 2026, 11:31');
    assert.equal(await page.style('#vault-head', 'position'), 'sticky');
    assert.equal(await page.style('#vault-head', 'top'), '0px');
    assert.equal(await page.attr('#vault-head', 'aria-live'), 'polite');
    assert.equal(await page.style('.vault', 'overflow'), 'visible');
    assert.deepEqual(
      await page.evaluate(`[...document.querySelector('.controls').children].map((c) => c.id)`),
      ['search-box', 'type-menu', 'sort-menu', 'basis-group', 'view-group'],
    );
    assert.equal(await page.attr('#search', 'placeholder'), 'Search: name, type, quality');
    assert.equal(await page.text('#type-face'), 'All types');
    assert.equal(await page.text('#sort-face'), 'Sort: Value');
    assert.equal(await page.text('#basis-label'), 'Value by');
    assert.equal(await page.shown('#basis-label'), true, 'the Value by label shows');
    assert.equal(await page.attr('#basis-auction', 'aria-pressed'), 'true');
    assert.equal(await page.attr('#view-bag', 'aria-pressed'), 'true');
    for (const selector of [
      '#search',
      '#type-menu',
      '#sort-menu',
      '#basis-group .seg-group',
      '#view-group',
    ]) {
      assert.equal(await height(page, selector), 44, `${selector} is 44 px high`);
    }
    const edges = await page.evaluate(
      `(() => { const c = document.querySelector('.controls'); const cs = getComputedStyle(c); const r = c.getBoundingClientRect(); const b = document.querySelector('#bag').getBoundingClientRect(); return [r.left + parseFloat(cs.paddingLeft), r.right - parseFloat(cs.paddingRight), b.left, b.right]; })()`,
    );
    assert.ok(Math.abs(edges[0] - edges[2]) <= 1, `left edges ${edges}`);
    assert.ok(Math.abs(edges[1] - edges[3]) <= 1, `right edges ${edges}`);
    const body = String(await page.visibleText('body'));
    assert.ok(!body.includes('Pick an item to see its count and value.'), 'no hint');
    assert.ok(!body.includes('slots free'), 'no free slots named');
    assert.equal(await page.evaluate(`document.querySelectorAll('#bag .free').length`), 0);
  });
  await withPage('slots', {}, async (page) => {
    assert.equal(await page.text('#head-items'), '12 items · 34 slots free');
    assert.equal(await page.text('#sum-stock-label'), 'Stock');
    assert.equal(await page.text('#sum-stock-value'), '12 items');
    assert.equal(await page.text('#sum-stock-note'), '125 units · 34 slots free');
    /** @type {number[]} */
    const tops = await page.evaluate(
      `[...document.querySelectorAll('#bag > *')].slice(0, 16).map((t) => Math.round(t.getBoundingClientRect().top))`,
    );
    assert.equal(new Set(tops.slice(0, 15)).size, 1, 'the first 15 tiles share one row');
    assert.ok(tops[15] > tops[0], 'the 16th starts the next row');
  });
  await withPage('slots', { lang: 'de-DE' }, async (page) => {
    assert.equal(await page.text('#head-items'), '12 Gegenstände · 34 Plätze frei');
    assert.equal(await page.text('#basis-label'), 'Wert nach');
    assert.equal(await page.text('#sum-stock-note'), '125 Stück · 34 Plätze frei');
  });
});

test('RD2 pin and release', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    const rest = await height(page, '#vault-head');
    await page.click(tile(2770));
    assert.equal(await page.text('a#pin-name'), 'Copper Ore');
    assert.equal(await page.style('#pin-name', 'color'), 'rgb(241, 233, 218)');
    assert.equal(
      await page.attr('#pin-name', 'href'),
      'https://umbralmarket.com/forever/item/2770?region=eu&set=D&faction=horde',
    );
    assert.equal(await page.text('#pin-sub'), 'Common · Ore & Stone · Kupfererz');
    assert.equal(await page.text('#pin-count-label'), 'Count');
    assert.equal(await page.text('#pin-count'), '51');
    assert.equal(await raw(page, '#pin-place'), ' · Bank');
    assert.equal(await page.text('#pin-auction-label'), 'Auction');
    assert.equal(await page.style('#pin-auction-label', 'color'), GOLD);
    assert.equal(await page.text('#pin-auction-total'), '71s 40c');
    assert.equal(await raw(page, '#pin-auction-each'), ' · 1s 40c each');
    assert.equal(await page.text('#pin-vendor-label'), 'Vendor');
    assert.notEqual(await page.style('#pin-vendor-label', 'color'), GOLD);
    assert.equal(await page.text('#pin-vendor-total'), '2s 55c');
    assert.equal(await raw(page, '#pin-vendor-each'), ' · 5c each');
    assert.equal(await page.text('a#pin-wowhead'), 'Wowhead');
    assert.equal(await page.attr('#pin-wowhead', 'aria-label'), 'Open on Wowhead');
    assert.equal(
      await page.attr('#pin-wowhead', 'href'),
      'https://www.wowhead.com/forever/item=2770',
    );
    assert.equal(await page.attr('#pin-release', 'aria-label'), 'Release the item');
    assert.equal(await height(page, '#vault-head'), rest, 'one height at rest and pinned');
    assert.equal(await ring(page, tile(2770)), GOLD);

    await page.click(tile(774));
    assert.equal(await raw(page, '#pin-place'), ' · Bank 10 · Bags 1');
    await page.click(tile(2589));
    assert.equal(await raw(page, '#pin-place'), ' · Mail 15 · Void storage 5');
    await page.click(tile(2318));
    assert.equal(await raw(page, '#pin-place'), ' · On auction');
    await page.click(tile(11084));
    assert.equal(await page.style('#pin-name', 'color'), 'rgb(77, 155, 255)');
    assert.equal(await page.text('#pin-auction-total'), '3g 39s 75c');
    assert.equal(await raw(page, '#pin-auction-each'), ' · 1g 13s 25c each');
    await page.click(tile(286979));
    assert.equal(await page.text('#pin-auction-total'), '40s');
    assert.equal(await raw(page, '#pin-auction-each'), '');
    assert.equal(await page.text('#pin-vendor-total'), 'n/a');
    await page.click(tile(4632));
    assert.equal(await page.text('#pin-sub'), 'Uncommon · Other');
    assert.equal(await page.text('#pin-auction-total'), 'n/a');
    assert.equal(await page.text('#pin-vendor-total'), 'n/a');
    await page.click('#basis-vendor');
    assert.equal(await page.style('#pin-vendor-label', 'color'), GOLD);
    assert.notEqual(await page.style('#pin-auction-label', 'color'), GOLD);
    await page.click('#basis-auction');
    const rels = await page.evaluate(
      `[...document.querySelectorAll('a[href*="umbralmarket.com"], a[href*="wowhead.com"]')].map((a) => a.rel)`,
    );
    for (const rel of rels) {
      const words = String(rel).split(/\s+/);
      assert.ok(words.includes('noopener') && words.includes('noreferrer'), `rel "${rel}"`);
    }

    await page.click(tile(2770));
    await page.click(tile(2770));
    assert.equal(await page.shown('#head-rest'), true, 'a second click releases');
    await page.click(tile(2770));
    await page.click('#pin-release');
    assert.equal(await page.shown('#head-rest'), true, 'the release button releases');
    await page.click(tile(2770));
    await page.evaluate('document.activeElement?.blur(); true');
    await page.press('Escape');
    assert.equal(await page.shown('#head-rest'), true, 'Escape releases');

    await page.click(tile(2770));
    await page.choose('#sort-select', 'name');
    await page.choose('#type-select', 'other');
    assert.match(String(await page.attr(tile(2770), 'class')), /\bfaded\b/);
    assert.equal(await page.attr(tile(2770), 'aria-pressed'), 'true');
    await page.click('#view-list');
    assert.equal(await page.text('a#pin-name'), 'Copper Ore');
    await page.click('#lang-de');
    assert.equal(await page.text('a#pin-name'), 'Kupfererz');
    assert.equal(await page.text('#pin-sub'), 'Gewöhnlich · Erz & Stein · Copper Ore');
    assert.equal(await page.text('#pin-count-label'), 'Anzahl');
    assert.equal(await page.text('#pin-auction-label'), 'Auktion');
    assert.equal(await page.text('#pin-auction-total'), '71s 40k');
    assert.equal(await raw(page, '#pin-auction-each'), ' · 1s 40k je Stück');
    assert.equal(
      await page.attr('#pin-wowhead', 'href'),
      'https://www.wowhead.com/forever/de/item=2770',
    );
    assert.equal(await page.attr('#pin-wowhead', 'aria-label'), 'Auf Wowhead öffnen');
    assert.equal(await page.attr('#pin-release', 'aria-label'), 'Gegenstand lösen');
  });
  await withPage('fixture', {}, async (page) => {
    await page.click('#view-list');
    await page.click('#list tbody tr[data-id="774"] td:nth-child(3)');
    assert.equal(await page.text('a#pin-name'), 'Malachite');
    await page.evaluate(`document.querySelector('#list tbody tr[data-id="1179"]').focus(); true`);
    await page.press('Enter');
    assert.equal(await page.text('a#pin-name'), 'Ice Cold Milk');
  });
  await withPage('slots', { width: 1440, height: 500 }, async (page) => {
    await page.evaluate(
      `(() => { const b = document.querySelector('#bag').getBoundingClientRect(); scrollTo(0, scrollY + b.top + b.height / 2 - innerHeight / 2); return true; })()`,
    );
    await page.settle();
    const top = await page.evaluate(
      `document.querySelector('#vault-head').getBoundingClientRect().top`,
    );
    const vaultTop = await page.evaluate(
      `document.querySelector('.vault').getBoundingClientRect().top`,
    );
    assert.ok(vaultTop < 0, `the vault has scrolled up (${vaultTop})`);
    assert.equal(top, 0, 'the vault head stays at the top');
  });
});

/** RD3: page language, query, matches at full strength, field count. */
const SEARCHES = /** @type {Array<[string, string, number[], string]>} */ ([
  ['en-US', 'uncommon', [249399, 248704, 774, 4632], '4 of 12'],
  ['de-DE', 'Linen', [2589, 4238], '2 von 12'],
  ['en-US', '  leinen   BEUTEL ', [4238], '1 of 12'],
  ['en-US', 'gross', [11084], '1 of 12'],
  ['en-US', 'GEKRÄUSELTE', [249399], '1 of 12'],
  ['en-US', '2589', [2589], '1 of 12'],
  ['en-US', 'selten', [11084, 286979], '2 of 12'],
  ['en-US', 'krauter', [249399], '1 of 12'],
  ['en-US', 'zzzz', [], '0 of 12'],
]);

test('RD3 search', { skip }, async () => {
  for (const lang of ['en-US', 'de-DE']) {
    await withPage('fixture', { lang }, async (page) => {
      for (const [where, query, matches, count] of SEARCHES) {
        if (where !== lang) {
          continue;
        }
        await page.fill('#search', query);
        await matchesFirst(page, matches, JSON.stringify(query));
        assert.equal(await page.text('#search-count'), count, JSON.stringify(query));
        assert.equal(await page.style('#search', 'borderTopColor'), GOLD);
        const color = await page.style('#search-count', 'color');
        assert.equal(color, matches.length === 0 ? ORANGE : GOLD, `count colour of ${query}`);
        const looks = await page.evaluate(
          `[...document.querySelectorAll('#bag .item')].map((t) => { const cs = getComputedStyle(t); return [t.classList.contains('faded'), cs.opacity + ' ' + cs.filter]; })`,
        );
        for (const [faded, look] of looks) {
          assert.equal(look, faded ? '0.28 grayscale(1)' : '1 none', `${query}: a tile's look`);
        }
      }
    });
  }
  await withPage('fixture', {}, async (page) => {
    assert.equal(await page.shown('#search-count'), false, 'no count without a filter');
    assert.equal(
      await page.attr('#search', 'aria-label'),
      'Search items by English or German name, type, quality or item ID',
    );
    await page.fill('#search', 'zzzz');
    assert.equal(await page.shown('#empty'), true);
    assert.equal(await page.text('#empty'), 'Nothing in the vault matches.');
    const above = await page.evaluate(
      `document.querySelector('#empty').getBoundingClientRect().bottom <= document.querySelector('#bag').getBoundingClientRect().top`,
    );
    assert.ok(above, 'the notice sits above the bag');
    await page.click('#view-list');
    assert.equal(await page.shown('#empty'), true);
    assert.equal(await page.shown('#list-wrap'), false, 'the notice takes the place of the list');
    await page.click('#view-bag');
    await page.fill('#search', 'uncommon');
    assert.equal(await page.text('#sum-stock-value'), '12 items');
    assert.equal(await page.text('#sum-stock-note'), '125 units');
    assert.equal(await page.text('#sum-auction-value'), '5g 92s 40c');
    assert.equal(await page.text('#sum-auction-note'), '10 of 12 items priced');
    assert.equal(await page.text('#sum-vendor-value'), '10s 62c');
    assert.equal(await page.text('#sum-vendor-note'), '9 of 12 items priced');
    assert.equal(await page.text('#sum-coin-value'), '6g 13s 40c');
    assert.equal(await page.text('#sum-coin-note'), 'carried by the banker');
    await page.click(tile(2770));
    assert.equal(await page.attr(tile(2770), 'aria-pressed'), 'true', 'a greyed tile pins');
    await page.click('#pin-release');
    await page.fill('#search', 'linen');
    await page.click('#view-list');
    assert.deepEqual(await rowIds(page), [2589, 4238]);
    assert.deepEqual(
      await page.evaluate(
        `[...document.querySelectorAll('#list-sums td')].map((td) => td.textContent)`,
      ),
      ['2 of 12 items shown', '', '21', '', '6s', '', '3s 22c'],
    );
    await page.fill('#search', '');
    assert.equal(await page.text('#list-sums td'), '12 of 12 items shown');
    await page.click('#view-bag');
    await page.evaluate(`document.querySelector('#search').focus(); true`);
    await page.fill('#search', 'linen');
    await page.press('Enter');
    assert.equal(await page.text('a#pin-name'), 'Linen Cloth');
    await page.press('Escape');
    assert.equal(await page.evaluate(`document.querySelector('#search').value`), '');
    assert.deepEqual(await strengths(page), [BAG, []]);
    assert.equal(await page.text('a#pin-name'), 'Linen Cloth', 'the pin stays');
    await page.fill('#search', 'linen');
    assert.equal(await page.shown('#search-clear'), true);
    assert.equal(await page.attr('#search-clear', 'aria-label'), 'Clear the search');
    await page.click('#search-clear');
    assert.equal(await page.evaluate(`document.querySelector('#search').value`), '');
    assert.equal(await page.shown('#search-clear'), false);
  });
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    assert.equal(await page.attr('#search', 'placeholder'), 'Suche: Name, Art, Qualität');
  });
  await withPage('slots', {}, async (page) => {
    await page.fill('#search', 'kupfer');
    const order = await page.evaluate(
      `[...document.querySelectorAll('#bag > *')].map((t) => t.classList.contains('free') ? 'free' : (t.classList.contains('faded') ? 'grey ' : 'full ') + t.dataset.id)`,
    );
    assert.deepEqual(order.slice(0, 3), ['full 2770', 'full 2770', 'full 2770']);
    assert.equal(order.slice(3, 17).filter((o) => o.startsWith('grey ')).length, 14);
    assert.deepEqual(order.slice(17), Array(34).fill('free'));
  });
});

test('RD4 type and sort menus', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    assert.deepEqual(await options(page, '#type-select'), [
      'All (12) · 5g 92s',
      'Cloth (1) · 6s',
      'Leather (1) · 4s 5c',
      'Herbs (1) · 79s 92c',
      'Ore & Stone (1) · 71s 40c',
      'Gems (1) · 1s 76c',
      'Enchanting (1) · 3g 39s',
      'Meat & Fish (1) · 32s 50c',
      'Consumables (1) · 2s 10c',
      'Gear (1) · 40s',
      'Other (3) · 14s 92c',
    ]);
    await page.click('#basis-vendor');
    assert.deepEqual(await options(page, '#type-select'), [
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
    ]);
    await page.click('#basis-auction');
    await page.choose('#type-select', 'other');
    assert.equal(await page.text('#type-face'), 'Other (3)');
    assert.equal(await page.style('#type-menu', 'borderTopColor'), GOLD);
    await matchesFirst(page, [248704, 4238, 4632], 'Other:');
    await page.click('#view-list');
    assert.deepEqual(await rowIds(page), [248704, 4238, 4632]);
    await page.click('#view-bag');
    await page.choose('#type-select', 'all');
    assert.deepEqual(await options(page, '#sort-select'), ['Value', 'Count', 'Name', 'Quality']);
    await page.choose('#sort-select', 'count');
    assert.equal(await page.text('#sort-face'), 'Sort: Count');
    assert.deepEqual(
      await page.bagIds(),
      [2770, 2589, 6522, 774, 1179, 2318, 249399, 11084, 286979, 248704, 4238, 4632],
    );
    assert.equal(await page.attr('#type-select', 'aria-label'), 'Type');
    assert.equal(await page.attr('#sort-select', 'aria-label'), 'Sort');
  });
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    assert.equal(await page.text('#type-face'), 'Alle Arten');
    assert.equal(await page.text('#sort-face'), 'Sortierung: Wert');
  });
  await withPage('real', {}, async (page) => {
    assert.deepEqual(await options(page, '#type-select'), ['All (0) · n/a']);
  });
});

/**
 * The tooltip as the visitor sees it: shown or not, its lines, and its box.
 *
 * @param {Page} page The page.
 * @returns {Promise<{ shown: boolean, lines: string[], name: string, rect: any }>} The tooltip.
 */
function readTip(page) {
  return page.evaluate(
    `(() => { const tip = document.querySelector('#tip'); const shown = tip.getClientRects().length > 0 && getComputedStyle(tip).visibility !== 'hidden'; const lines = [...tip.children].map((line) => line.classList.contains('tip-row') ? [...line.children].map((c) => c.textContent).join(' ') : line.textContent); const r = tip.getBoundingClientRect(); return { shown, lines, name: shown ? getComputedStyle(tip.firstElementChild).color : '', rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }; })()`,
  );
}

/**
 * The box of the first bag tile of an item, in window coordinates.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector of the tile.
 * @param {number} [index] Which of the matching tiles, 0 first.
 * @returns {Promise<any>} The box.
 */
function box(page, selector, index = 0) {
  return page.evaluate(
    `(() => { const r = document.querySelectorAll(${JSON.stringify(selector)})[${index}].getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; })()`,
  );
}

test('RD5 tooltip', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.hover(tile(2770));
    let tip = await readTip(page);
    assert.equal(tip.shown, true);
    assert.equal(await page.attr('#tip', 'role'), 'tooltip');
    const tips = await page.evaluate(
      `[...document.querySelectorAll('[role="tooltip"]')].filter((t) => t.getClientRects().length > 0).length`,
    );
    assert.equal(tips, 1, 'one shown element with role tooltip');
    assert.deepEqual(tip.lines, [
      'Copper Ore',
      'Kupfererz',
      'Common · Ore & Stone · 51 in stock',
      'Auction 71s 40c · 1s 40c each',
      'Vendor 2s 55c · 5c each',
    ]);
    assert.equal(tip.name, 'rgb(241, 233, 218)');
    assert.equal(await page.style('#tip', 'pointerEvents'), 'none');
    assert.equal(await page.attr(tile(2770), 'aria-label'), 'Copper Ore, 51, 71s 40c');

    await page.hover(tile(6522));
    tip = await readTip(page);
    const fish = await box(page, tile(6522));
    assert.ok(Math.abs(tip.rect.bottom + 8 - fish.top) <= 1, 'its bottom 8 px above the tile');
    const centres = [(tip.rect.left + tip.rect.right) / 2, (fish.left + fish.right) / 2];
    assert.ok(Math.abs(centres[0] - centres[1]) <= 1, `centred: ${centres}`);

    await page.hover(tile(4632));
    tip = await readTip(page);
    assert.deepEqual(tip.lines, [
      'Ornate Bronze Lockbox',
      'Uncommon · Other · 1 in stock',
      'Auction n/a',
      'Vendor n/a',
    ]);
    assert.equal(tip.name, 'rgb(55, 217, 74)');
    await page.hover(tile(286979));
    assert.equal((await readTip(page)).lines[3], 'Auction 40s');

    await page.mouseAway();
    assert.equal((await readTip(page)).shown, false, 'leaving the tile hides it');

    await page.fill('#search', 'zzzz');
    await page.hover(tile(2770));
    assert.equal((await readTip(page)).shown, true, 'shown over a greyed tile');
    const greyed = await page.evaluate(
      `(() => { const tip = document.querySelector('#tip'); return [getComputedStyle(tip).opacity, document.querySelector(${JSON.stringify(tile(2770))}).contains(tip)]; })()`,
    );
    assert.deepEqual(greyed, ['1', false], 'full strength, outside the greyed tile');
    await page.fill('#search', '');
    await page.mouseAway();

    await page.press('Tab');
    await page.evaluate(
      `(() => { document.body.style.minHeight = '3000px'; const t = document.querySelector(${JSON.stringify(tile(774))}); scrollBy(0, t.getBoundingClientRect().top - 20); t.focus({ preventScroll: true }); return true; })()`,
    );
    await page.settle();
    tip = await readTip(page);
    const malachite = await box(page, tile(774));
    assert.equal(tip.shown, true, 'keyboard focus shows it');
    assert.ok(Math.abs(malachite.top - 20) <= 1, `the tile's top at 20 px (${malachite.top})`);
    assert.ok(Math.abs(tip.rect.top - (malachite.bottom + 8)) <= 1, 'below the tile');
  });
  await withPage('fixture', {}, async (page) => {
    await page.evaluate('document.activeElement?.blur(); true');
    /** @type {string | null} */
    let first = null;
    for (let step = 0; step < 40 && first === null; step++) {
      await page.press('Tab');
      first = await page.evaluate(
        `document.activeElement?.classList.contains('item') ? document.activeElement.getAttribute('aria-label') : null`,
      );
    }
    assert.ok(first !== null, 'Tab reaches a tile');
    const tip = await readTip(page);
    assert.equal(tip.shown, true, 'Tab onto a tile shows it');
    assert.equal(tip.lines[0], String(first).split(', ')[0]);
    for (let step = 0; step < 12; step++) {
      await page.press('Tab');
    }
    const away = await page.evaluate(`document.activeElement?.classList.contains('item')`);
    assert.equal(away, false, 'focus has left the bag');
    assert.equal((await readTip(page)).shown, false, 'Tab away hides it');
  });
  await withPage('fixture', { width: 900, height: 900 }, async (page) => {
    /** @type {number[]} */
    const tops = await page.evaluate(
      `[...document.querySelectorAll('#bag .item')].map((t) => Math.round(t.getBoundingClientRect().top))`,
    );
    const last = tops.filter((t) => t === tops[0]).length - 1;
    for (const index of [0, last]) {
      await page.hover('#bag .item', index);
      const tip = await readTip(page);
      assert.equal(tip.shown, true);
      assert.ok(tip.rect.left >= 0 && tip.rect.right <= 900, `inside the window: ${index}`);
      assert.ok(tip.rect.top >= 0 && tip.rect.bottom <= 900, `inside the window: ${index}`);
    }
  });
  await withPage('fixture', { touch: true }, async (page) => {
    await page.touch(tile(2770), 'touchStart');
    assert.equal((await readTip(page)).shown, false, 'a finger shows none');
    await page.touch(tile(2770), 'touchEnd');
    assert.equal((await readTip(page)).shown, false, 'a tap shows none');
  });
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    await page.hover(tile(2770));
    assert.deepEqual((await readTip(page)).lines, [
      'Kupfererz',
      'Copper Ore',
      'Gewöhnlich · Erz & Stein · 51 auf Lager',
      'Auktion 71s 40k · 1s 40k je Stück',
      'Händler 2s 55k · 5k je Stück',
    ]);
  });
  await withPage('fixture', { width: 390, height: 844 }, async (page) => {
    await page.hover(tile(2770));
    assert.equal((await readTip(page)).shown, false, 'none in the narrow layout');
  });
  await withPage('slots', {}, async (page) => {
    await page.hover(tile(2770), 2);
    const lines = (await readTip(page)).lines;
    assert.equal(lines[2], 'Common · Ore & Stone · 51 in stock');
    assert.equal(lines[3], 'Auction 71s 40c · 1s 40c each');
  });
});

test('RD6 free slots and stacks', { skip }, async () => {
  await withPage('slots', {}, async (page) => {
    const tiles = await page.evaluate(
      `[...document.querySelectorAll('#bag .item')].map((t) => [Number(t.dataset.id), t.querySelector('.count')?.textContent ?? null, t.querySelector('.caption').textContent, t.getAttribute('aria-label')])`,
    );
    assert.deepEqual(tiles, [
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
    ]);
    const free = await page.evaluate(
      `(() => { const all = [...document.querySelectorAll('#bag > *')]; const free = all.filter((t) => t.classList.contains('free')); const r = free[0].getBoundingClientRect(); return { count: free.length, last: all.slice(-free.length).every((t) => t.classList.contains('free')), size: [r.width, r.height], text: free.map((t) => t.textContent).join(''), hidden: free.every((t) => t.getAttribute('aria-hidden') === 'true'), focus: free.every((t) => t.tabIndex === -1) }; })()`,
    );
    assert.deepEqual(free, {
      count: 34,
      last: true,
      size: [60, 60],
      text: '',
      hidden: true,
      focus: true,
    });
    await page.evaluate(`document.querySelectorAll('#bag .item')[3].click(); true`);
    await page.settle();
    const rings = await page.evaluate(
      `[...document.querySelectorAll('#bag .item')].slice(1, 6).map((t) => getComputedStyle(t.querySelector('.slot')).borderTopColor)`,
    );
    assert.deepEqual(
      rings.map((/** @type {string} */ c) => c === GOLD),
      [false, true, true, true, false],
    );
    assert.equal(await page.text('#pin-count'), '51');
    await page.click('#view-list');
    assert.equal((await rowIds(page)).length, 12);
    assert.equal(await page.evaluate(`document.querySelectorAll('#bag .free').length`), 0);
  });
  await withPage('fixture', {}, async (page) => {
    assert.equal(await page.evaluate(`document.querySelectorAll('#bag .free').length`), 0);
    assert.ok(!String(await page.visibleText('body')).includes('slots free'));
  });
  await withPage('slots', { width: 390, height: 844, mobile: true }, async (page) => {
    const order = await page.evaluate(
      `[...document.querySelectorAll('#bag > *')].map((t) => (t.classList.contains('free') ? 'free' : 'item'))`,
    );
    assert.deepEqual(order, [...Array(17).fill('item'), ...Array(34).fill('free')]);
    assert.equal(await page.shown('#free-line'), true);
    assert.equal(await page.text('#free-line'), '34 slots free');
    const under = await page.evaluate(
      `document.querySelector('#free-line').getBoundingClientRect().top >= document.querySelector('#bag').getBoundingClientRect().bottom`,
    );
    assert.ok(under, 'the line sits under the bag');
  });
  await withPage('fixture', { width: 390, height: 844, mobile: true }, async (page) => {
    assert.equal(await page.evaluate(`document.querySelectorAll('#bag .free').length`), 0);
    assert.ok(!String(await page.visibleText('body')).includes('slots free'));
  });
});

test('RD7 narrow layout', { skip }, async () => {
  const phone = { width: 390, height: 844, mobile: true };
  await withPage('fixture', phone, async (page) => {
    assert.equal(await page.attr('#search', 'placeholder'), 'Search');
    await page.fill('#search', 'uncommon');
    assert.equal(await page.shown('#match-line'), true);
    assert.equal(await page.text('#match-line'), '4 of 12 match');
    assert.equal(await page.style('#match-line', 'color'), GOLD);
    await matchesFirst(page, [249399, 248704, 774, 4632], 'narrow:');
    const above = await page.evaluate(
      `document.querySelector('#match-line').getBoundingClientRect().bottom <= document.querySelector('#bag').getBoundingClientRect().top`,
    );
    assert.ok(above, 'the line sits above the bag');
    assert.equal(await page.shown('#search-count'), false, 'no count in the narrow field');
    await page.fill('#search', 'gross');
    assert.equal(await page.text('#match-line'), '1 of 12 matches');
    await page.fill('#search', 'zzzz');
    assert.equal(await page.text('#match-line'), '0 of 12 match · Nothing in the vault matches.');
    assert.equal(await page.style('#match-line', 'color'), ORANGE);
    assert.deepEqual(await strengths(page), [[], BAG]);
    assert.equal(await page.shown('#empty'), false, 'the line says it, not the notice');
    await page.fill('#search', '');
    assert.equal(await page.shown('#match-line'), false);

    const chips = await page.evaluate(
      `(() => { const chips = document.querySelector('#chips'); const tops = [...chips.querySelectorAll('button[data-type]')].map((b) => Math.round(b.getBoundingClientRect().top)); return { types: [...chips.querySelectorAll('button[data-type]')].map((b) => b.dataset.type), rows: new Set(tops).size, scrolls: chips.scrollWidth > chips.clientWidth }; })()`,
    );
    assert.deepEqual(chips.types, [
      'all',
      'cloth',
      'leather',
      'herb',
      'ore',
      'gem',
      'ench',
      'meat',
      'cons',
      'gear',
      'other',
    ]);
    assert.equal(chips.rows, 1, 'one row');
    assert.ok(chips.scrolls, 'it scrolls sideways');

    await page.touch(tile(2770), 'touchStart');
    await page.touch(tile(2770), 'touchEnd');
    assert.equal(await page.shown('#panel'), true, 'a tap opens the sheet');
    assert.equal(await page.shown('#tip'), false, 'no tooltip after the tap');
    assert.equal(await page.text('a#panel-name'), 'Copper Ore');
    assert.equal(
      await page.attr('a#panel-name', 'href'),
      'https://umbralmarket.com/forever/item/2770?region=eu&set=D&faction=horde',
    );
    assert.equal(await page.text('#panel-sub'), 'Common · Ore & Stone · Kupfererz');
    assert.equal(await page.text('#panel-close'), 'Close');
    assert.equal(await page.text('#panel-count'), '51');
    assert.equal(await page.text('#panel-where'), 'Bank 51');
    assert.equal(await page.text('#panel-auction-each'), '1s 40c');
    assert.equal(await page.text('#panel-auction-total'), '71s 40c');
    assert.equal(await page.attr('#panel-auction', 'data-chosen'), 'true');
    assert.equal(await page.text('#panel-vendor-each'), '5c');
    assert.equal(await page.text('#panel-vendor-total'), '2s 55c');
    assert.equal(await page.text('a#panel-wowhead'), 'Open on Wowhead');
    assert.equal(
      await page.attr('a#panel-wowhead', 'href'),
      'https://www.wowhead.com/forever/item=2770',
    );

    await page.click('#panel-close');
    assert.equal(await page.shown('#panel'), false);
    assert.equal(await ring(page, tile(2770)), 'rgb(74, 66, 56)', 'Close releases');
    await page.click(tile(2770));
    await page.press('Escape');
    assert.equal(await page.shown('#panel'), false);
    assert.equal(await ring(page, tile(2770)), 'rgb(74, 66, 56)', 'Escape releases');
    await page.touch(tile(2770), 'touchStart');
    await page.touch(tile(2770), 'touchEnd');
    assert.equal(await page.shown('#panel'), true);
    await page.touch(tile(2770), 'touchStart');
    await page.touch(tile(2770), 'touchEnd');
    assert.equal(await page.shown('#panel'), false, 'a second tap releases');
    assert.equal(await ring(page, tile(2770)), 'rgb(74, 66, 56)', 'the ring goes back');

    for (const selector of ['#deposit', '#vault-head']) {
      assert.equal(await page.shown(selector), false, `no ${selector}`);
    }
  });
  await withPage('fixture', { ...phone, lang: 'de-DE' }, async (page) => {
    assert.equal(await page.attr('#search', 'placeholder'), 'Suchen');
  });
  await withPage('real', phone, async (page) => {
    assert.deepEqual(
      await page.evaluate(
        `[...document.querySelectorAll('#chips button[data-type]')].map((b) => b.dataset.type)`,
      ),
      ['all'],
    );
  });
});

test('RD8 widths', { skip }, async () => {
  for (const name of ['fixture', 'slots']) {
    for (const lang of ['en-US', 'de-DE']) {
      await withPage(name, { lang }, async (page) => {
        for (const view of ['bag', 'list']) {
          await page.click(`#view-${view}`);
          for (const width of [900, 1280, 1440, 1920]) {
            await page.resize(width, 900);
            const where = `${name} ${lang} ${view} ${width}`;
            const fit = await page.evaluate(
              `(() => { const out = { page: document.documentElement.scrollWidth <= innerWidth }; const table = document.querySelector('#list'); if (table.getClientRects().length > 0) { const t = table.getBoundingClientRect(); const v = document.querySelector('.vault').getBoundingClientRect(); const scroll = document.querySelector('.table-scroll'); out.heads = [...table.querySelectorAll('thead th')].every((th) => th.getBoundingClientRect().right <= t.right + 0.5); out.table = t.right <= v.right + 0.5; out.scroll = scroll.scrollWidth <= scroll.clientWidth; } return out; })()`,
            );
            assert.equal(fit.page, true, `${where}: no sideways scroll`);
            if (view === 'list') {
              assert.equal(fit.heads, true, `${where}: every heading inside the table`);
              assert.equal(fit.table, true, `${where}: the table inside the vault`);
              assert.equal(fit.scroll, true, `${where}: the table does not scroll`);
            }
          }
        }
      });
    }
  }
});

test('RD9 no third-party requests', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.click(tile(2770));
  });
  assert.ok(seen.length > 0, 'requests were recorded');
  assert.deepEqual(
    seen.filter(({ origin, url }) => !url.startsWith(`${origin}/`)),
    [],
  );
});

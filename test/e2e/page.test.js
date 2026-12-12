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
 * End-to-end checks D1 to D14: the `fixture` and `real` sites,
 * built from the acceptance fixture, in headless Chromium with the time zone
 * Europe/Berlin.
 *
 * @module test/e2e/page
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

/** The browser found on `PATH`, or `null`. */
const browserPath = findBrowser(process.env.PATH ?? '');

/** Skip reason when no browser is found; `false` when one is. */
const skip = browserPath === null ? NO_BROWSER : false;

/** Gold of the chosen basis, a selected tile and the focus outline. */
const GOLD = 'rgb(230, 180, 80)';

/** The bag's order by auction value. */
const DEFAULT_ORDER = [
  11084, 249399, 2770, 286979, 6522, 248704, 2589, 2318, 1179, 774, 4238, 4632,
];

/** The bag of the fixture: id, count on the icon (`null` for none), caption. */
const BAG = [
  [11084, '3', '3g 39s'],
  [249399, '4', '79s 92c'],
  [2770, '51', '71s 40c'],
  [286979, null, '40s'],
  [6522, '13', '32s 50c'],
  [248704, null, '14s 92c'],
  [2589, '20', '6s'],
  [2318, '9', '4s 5c'],
  [1179, '10', '2s 10c'],
  [774, '11', '1s 76c'],
  [4238, null, 'n/a'],
  [4632, null, 'n/a'],
];

/** The type filter of the fixture: type, label, count, value. */
const TYPES = [
  ['all', 'All', '12', '5g 92s'],
  ['cloth', 'Cloth', '1', '6s'],
  ['leather', 'Leather', '1', '4s 5c'],
  ['herb', 'Herbs', '1', '79s 92c'],
  ['ore', 'Ore & Stone', '1', '71s 40c'],
  ['gem', 'Gems', '1', '1s 76c'],
  ['ench', 'Enchanting', '1', '3g 39s'],
  ['meat', 'Meat & Fish', '1', '32s 50c'],
  ['cons', 'Consumables', '1', '2s 10c'],
  ['gear', 'Gear', '1', '40s'],
  ['other', 'Other', '3', '14s 92c'],
];

/** The page's Content-Security-Policy: nothing from another origin. */
const CSP = "default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'";

/**
 * The running sites and browser.
 *
 * @typedef {object} World
 * @property {Browser} browser The browser.
 * @property {Record<string, Site>} sites The sites by name: `fixture`, `real`, and
 *   `slots`, the fixture with free slots and stacks.
 * @property {string} temp Folder of the built sites.
 */

/** @type {Promise<World> | undefined} */
let started;
/** @type {{ origin: string, url: string }[]} Every request any page made, with its site. */
const seen = [];

if (browserPath === null && process.env.CI) {
  test('A6 a browser is on PATH', () => {
    assert.fail(NO_BROWSER);
  });
}

/**
 * The sites and the browser, built and started by the first test that needs
 * them, so a run that selects none of this file's tests starts nothing and
 * ends.
 *
 * @returns {Promise<World>} The running world.
 */
function world() {
  started ??= (async () => {
    const temp = await makeTemp('bierfaust-e2e-');
    buildSite(join(REPO, 'test/fixtures/acceptance/inventory.json'), join(temp, 'fixture'));
    buildSite(join(REPO, 'test/fixtures/real-2026-12-11/inventory.json'), join(temp, 'real'));
    buildSite(join(REPO, 'test/fixtures/acceptance/inventory-slots.json'), join(temp, 'slots'));
    const sites = {
      fixture: await serveSite(join(temp, 'fixture')),
      real: await serveSite(join(temp, 'real')),
      slots: await serveSite(join(temp, 'slots')),
    };
    const browser = await launchBrowser(String(browserPath));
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
 * the requests it made for D12.
 *
 * @param {string} name `fixture`, `real` or `slots`.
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
 * Assert that an element holds every one of some texts.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector.
 * @param {string[]} parts Texts that must occur.
 * @returns {Promise<void>} Resolves when all occur.
 */
async function hasTexts(page, selector, parts) {
  const text = await page.text(selector);
  assert.notEqual(text, null, `${selector} exists`);
  for (const part of parts) {
    assert.ok(String(text).includes(part), `${selector} holds "${part}"; it reads "${text}"`);
  }
}

/**
 * Wait until an element is shown or hidden.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector.
 * @param {boolean} want `true` for shown.
 * @returns {Promise<void>} Resolves once the element is in that state.
 */
async function expectShown(page, selector, want) {
  const s = JSON.stringify(selector);
  await page.waitFor(
    `(() => { const el = document.querySelector(${s}); return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'; })() === ${want}`,
    3000,
  );
}

/**
 * The border, shadow and outline colours of an element, and of a tile's slot.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector.
 * @returns {Promise<string>} The computed values, joined.
 */
function ring(page, selector) {
  return page.evaluate(
    `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return ''; return [el, el.querySelector('.slot')].filter(Boolean).map((e) => { const cs = getComputedStyle(e); return [cs.borderTopColor, cs.boxShadow, cs.outlineColor].join(' '); }).join(' '); })()`,
  );
}

/**
 * The `aria-pressed` values of some buttons.
 *
 * @param {Page} page The page.
 * @param {string[]} selectors CSS selectors.
 * @returns {Promise<(string | null)[]>} The values, in order.
 */
function pressed(page, selectors) {
  return Promise.all(selectors.map((selector) => page.attr(selector, 'aria-pressed')));
}

/**
 * Selector of the bag tile of an item.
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
 * greyed, both in the bag order by auction value.
 *
 * @param {Page} page The page.
 * @param {number[]} matches Ids of the matches, in order.
 * @returns {Promise<void>} Resolves when the bag is so.
 */
async function matchesFirst(page, matches) {
  const rest = DEFAULT_ORDER.filter((id) => !matches.includes(id));
  assert.deepEqual(await page.bagIds(), [...matches, ...rest], 'the matches lead the bag');
  assert.deepEqual(await strengths(page), [matches, rest], 'the rest is greyed');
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

test('D1 header, tiles and footer', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    assert.equal(await page.text('#eyebrow'), 'Temporary guild bank · Horde · RP ruleset');
    assert.equal(await page.text('#title'), 'Zum Goldenen Hahn');
    assert.equal(
      await page.text('#deposit'),
      'Kept by Verwalter Bierfaust in Orgrimmar. Deposit by in-game mail to that name.',
    );
    assert.match(String(await page.attr('img#banner', 'src')), /img\/banner\.jpg$/);
    assert.ok(String((await page.attr('img#banner', 'alt')) ?? '').trim().length > 0, 'banner alt');
    await hasTexts(page, '#sum-stock', ['Stock', '12 items', '125 units']);
    await hasTexts(page, '#sum-auction', ['Auction value', '5g 92s 40c', '10 of 12 items priced']);
    await hasTexts(page, '#sum-vendor', ['Vendor value', '10s 62c', '9 of 12 items priced']);
    await hasTexts(page, '#sum-coin', ['Coin', '6g 13s 40c', 'carried by the banker']);
    await hasTexts(page, '#vault-heading', ['The vault, one bag']);
    await hasTexts(page, '#head-items', ['12 items']);
    await hasTexts(page, '#snapshot', ['Snapshot of 11 Dec 2026, 11:31']);
    await hasTexts(page, '#footer-prices', [
      'Auction prices: Horde auction house, EU, RP ruleset, scan of 11 Dec 2026, 12:00 CET.',
    ]);
    assert.equal(await page.text('#footer-prices a#umbral-link'), 'Data by Umbral Market');
    assert.equal(await page.attr('#umbral-link', 'href'), 'https://umbralmarket.com/forever');
    await hasTexts(page, '#footer-sources', [
      'Vendor prices: Umbral Market item data. Counts and coin: lagerbuch snapshot of 11 Dec 2026, 11:31.',
    ]);
    const body = String(await page.visibleText('body'));
    assert.doesNotMatch(body, /stack/i);
    assert.ok(!body.includes('Sample'), 'no "Sample"');
    assert.ok(!body.includes('Banker: publish a snapshot'), 'no upload link');
  });
});

test('D2 defaults and the bag', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    for (const selector of ['#view-bag', '#basis-auction']) {
      assert.equal(await page.attr(selector, 'aria-pressed'), 'true', selector);
    }
    assert.equal(await page.evaluate(`document.querySelector('#sort-select').value`), 'value');
    assert.equal(await page.text('#sort-face'), 'Sort: Value');
    assert.equal(await page.evaluate(`document.querySelector('#type-select').value`), 'all');
    assert.equal(await page.text('#type-face'), 'All types');
    await expectShown(page, '#head-rest', true);
    await expectShown(page, '#head-pin', false);
    assert.ok(
      !String(await page.visibleText('body')).includes('Pick an item to see its count and value.'),
      'no hint',
    );
    /** @type {{ id: number, count: string | null, caption: string | null, img: boolean, glyph: boolean }[]} */
    const tiles = await page.evaluate(
      `[...document.querySelectorAll('#bag .item')].map((el) => ({ id: Number(el.dataset.id), count: el.querySelector('.count')?.textContent.trim() ?? null, caption: el.querySelector('.caption')?.textContent.trim() ?? null, img: el.querySelector('.slot img.icon') !== null, glyph: el.querySelector('.glyph') !== null }))`,
    );
    assert.deepEqual(
      tiles.map((t) => [t.id, t.count, t.caption]),
      BAG,
    );
    for (const t of tiles) {
      const drawn = t.id === 286979 || t.id === 4632;
      assert.equal(t.glyph, drawn, `glyph of ${t.id}`);
      assert.equal(t.img, !drawn, `icon of ${t.id}`);
    }
    assert.equal(
      await page.evaluate(
        `document.querySelectorAll('#bag .item:not([data-id]), #bag .item[data-id=""], #bag .free').length`,
      ),
      0,
      'no empty tile',
    );
  });
});

test('D3 sorting', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.choose('#sort-select', 'count');
    assert.deepEqual(
      await page.bagIds(),
      [2770, 2589, 6522, 774, 1179, 2318, 249399, 11084, 286979, 248704, 4238, 4632],
    );
    await page.choose('#sort-select', 'name');
    assert.deepEqual(
      await page.bagIds(),
      [2770, 6522, 249399, 1179, 11084, 2318, 4238, 2589, 774, 4632, 286979, 248704],
    );
    await page.choose('#sort-select', 'quality');
    assert.deepEqual(
      await page.bagIds(),
      [11084, 286979, 249399, 248704, 774, 4632, 2770, 6522, 2589, 2318, 1179, 4238],
    );
    await page.choose('#sort-select', 'value');
    await page.click('#basis-vendor');
    assert.deepEqual(
      await page.bagIds(),
      [2589, 2770, 774, 2318, 249399, 4238, 6522, 1179, 11084, 4632, 286979, 248704],
    );
    assert.ok((await ring(page, '#sum-vendor')).includes(GOLD), 'vendor tile is gold');
    assert.ok(!(await ring(page, '#sum-auction')).includes(GOLD), 'auction tile is not gold');
  });
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    await page.choose('#sort-select', 'name');
    assert.deepEqual(
      await page.bagIds(),
      [6522, 1179, 249399, 11084, 286979, 2770, 2318, 4238, 2589, 774, 4632, 248704],
    );
  });
});

test('D4 type filter', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    const options = await page.evaluate(
      `[...document.querySelectorAll('#type-select option')].map((o) => [o.value, o.textContent])`,
    );
    assert.deepEqual(
      options,
      TYPES.map(([type, label, count, value]) => [type, `${label} (${count}) · ${value}`]),
    );
    await page.choose('#type-select', 'other');
    assert.equal(await page.text('#type-face'), 'Other (3)');
    await matchesFirst(page, [248704, 4238, 4632]);
    await hasTexts(page, '#sum-stock', ['12 items', '125 units']);
    await hasTexts(page, '#sum-auction', ['5g 92s 40c', '10 of 12 items priced']);
    await hasTexts(page, '#sum-vendor', ['10s 62c', '9 of 12 items priced']);
    await hasTexts(page, '#sum-coin', ['6g 13s 40c']);
  });
});

test('D5 search', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.fill('#search', 'linen');
    await matchesFirst(page, [2589, 4238]);
    await page.fill('#search', 'LINEN');
    await matchesFirst(page, [2589, 4238]);
    await page.fill('#search', 'xyz');
    await matchesFirst(page, []);
    await expectShown(page, '#empty', true);
    assert.equal(await page.text('#empty'), 'Nothing in the vault matches.');
    await page.fill('#search', '');
    await page.choose('#type-select', 'other');
    await page.fill('#search', 'linen');
    await matchesFirst(page, [4238]);
    await page.choose('#type-select', 'all');
    await page.fill('#search', 'leinen');
    await matchesFirst(page, [2589, 4238]);
  });
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    await page.fill('#search', 'leinen');
    await matchesFirst(page, [2589, 4238]);
  });
});

test('D6 the pinned item in the vault head', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.click(tile(2770));
    assert.equal(await page.text('a#pin-name'), 'Copper Ore');
    assert.equal(
      await page.attr('a#pin-name', 'href'),
      'https://umbralmarket.com/forever/item/2770?region=eu&set=D&faction=horde',
    );
    assert.equal(await page.text('#pin-sub'), 'Common · Ore & Stone · Kupfererz');
    assert.equal(await page.text('#pin-count'), '51');
    assert.equal(await raw(page, '#pin-place'), ' · Bank');
    assert.equal(await page.text('#pin-auction-total'), '71s 40c');
    assert.equal(await raw(page, '#pin-auction-each'), ' · 1s 40c each');
    assert.match(String(await page.attr('#pin-auction', 'class')), /\bchosen\b/);
    assert.equal(await page.text('#pin-vendor-total'), '2s 55c');
    assert.equal(await raw(page, '#pin-vendor-each'), ' · 5c each');
    assert.equal(await page.text('a#pin-wowhead'), 'Wowhead');
    assert.equal(await page.attr('a#pin-wowhead', 'aria-label'), 'Open on Wowhead');
    assert.equal(
      await page.attr('a#pin-wowhead', 'href'),
      'https://www.wowhead.com/forever/item=2770',
    );
    assert.equal(await page.evaluate(`document.querySelector('#panel-id')`), null, 'no Item row');
    assert.ok(!String(await page.text('#head-pin')).includes('2770'), 'the head shows no item id');
    await page.click(tile(2589));
    assert.equal(await raw(page, '#pin-place'), ' · Mail 15 · Void storage 5');
    await page.click(tile(774));
    assert.equal(await raw(page, '#pin-place'), ' · Bank 10 · Bags 1');
    await page.click(tile(2318));
    assert.equal(await raw(page, '#pin-place'), ' · On auction');
    await page.click(tile(4632));
    for (const selector of ['#pin-auction-total', '#pin-vendor-total']) {
      assert.equal(await page.text(selector), 'n/a', selector);
    }
    assert.equal(await page.shown('#panel'), false, 'no side panel');
    const rels = await page.evaluate(
      `[...document.querySelectorAll('a[href*="umbralmarket.com"], a[href*="wowhead.com"]')].map((a) => a.rel)`,
    );
    assert.ok(rels.length > 0, 'links to Umbral Market and Wowhead exist');
    for (const rel of rels) {
      const words = String(rel).split(/\s+/);
      assert.ok(words.includes('noopener') && words.includes('noreferrer'), `rel "${rel}"`);
    }
    assert.equal(await page.style('#vault-head', 'position'), 'sticky');
    assert.equal(await page.style('#vault-head', 'top'), '0px');
  });
});

test('D7 list view', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.click('#view-list');
    await expectShown(page, '#list', true);
    assert.deepEqual(
      await page.evaluate(
        `[...document.querySelectorAll('#list thead th')].map((th) => th.textContent.trim())`,
      ),
      ['Item', 'Type', 'Count', 'Auction each', 'Auction total', 'Vendor each', 'Vendor total'],
    );
    /** @type {{ id: number, href: string | null }[]} */
    const rows = await page.evaluate(
      `[...document.querySelectorAll('#list tbody tr[data-id]')].map((tr) => ({ id: Number(tr.dataset.id), href: tr.cells[0]?.querySelector('a')?.getAttribute('href') ?? null }))`,
    );
    assert.deepEqual(
      rows.map((row) => row.id),
      DEFAULT_ORDER,
    );
    for (const row of rows) {
      assert.equal(
        row.href,
        `https://umbralmarket.com/forever/item/${row.id}?region=eu&set=D&faction=horde`,
      );
    }
    const rels = await page.evaluate(
      `[...document.querySelectorAll('#list tbody a')].map((a) => a.rel)`,
    );
    assert.deepEqual(rels, Array(12).fill('noopener noreferrer'));
    await hasTexts(page, '#list-sums', ['125', '5g 92s 40c', '10s 62c']);
    assert.equal(await page.shown('#show-all'), false, 'no Show all button');
  });
});

test('D8 German', { skip }, async () => {
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    assert.equal(await page.evaluate('document.documentElement.lang'), 'de');
    assert.equal(await page.text('#eyebrow'), 'Vorläufige Gildenbank · Horde · RP-Regelwerk');
    assert.equal(
      await page.text('#deposit'),
      'Verwaltet von Verwalter Bierfaust in Orgrimmar. Einlagen per Ingame-Post an diesen Namen.',
    );
    await hasTexts(page, '#sum-stock', ['Bestand', '12 Gegenstände', '125 Stück']);
    await hasTexts(page, '#sum-auction', [
      'Auktionswert',
      '5g 92s 40k',
      '10 von 12 Gegenständen bepreist',
    ]);
    await hasTexts(page, '#sum-coin', ['Münzen', '6g 13s 40k', 'beim Bankier']);
    await hasTexts(page, '#vault-heading', ['Der Tresor, ein Beutel']);
    await hasTexts(page, '#snapshot', ['Stand vom 11. Dez. 2026, 11:31']);
    const first = await page.attr('#bag .item', 'aria-label');
    assert.ok(String(first).startsWith('Großer gleißender Splitter'), `first tile "${first}"`);
    await hasTexts(page, '#footer-prices', [
      'Auktionspreise: Auktionshaus der Horde, EU, RP-Regelwerk, Scan vom 11. Dez. 2026, 12:00 MEZ.',
    ]);
    await page.click(tile(2770));
    assert.equal(await page.text('a#pin-name'), 'Kupfererz');
    assert.equal(await page.text('#pin-sub'), 'Gewöhnlich · Erz & Stein · Copper Ore');
    assert.equal(
      await page.attr('a#pin-wowhead', 'href'),
      'https://www.wowhead.com/forever/de/item=2770',
    );
  });
});

test('D9 the language switch is remembered', { skip }, async () => {
  const english = 'Temporary guild bank · Horde · RP ruleset';
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    assert.equal(await page.evaluate('document.documentElement.lang'), 'de');
    await page.click('#lang-en');
    assert.equal(await page.evaluate('document.documentElement.lang'), 'en');
    assert.equal(await page.text('#eyebrow'), english);
    await page.reload();
    assert.equal(await page.evaluate('document.documentElement.lang'), 'en');
    assert.equal(await page.text('#eyebrow'), english);
  });
  await withPage('fixture', { lang: 'en-US' }, async (page) => {
    assert.equal(await page.evaluate('document.documentElement.lang'), 'en');
    assert.equal(await page.text('#eyebrow'), english);
  });
});

test('D10 narrow layout', { skip }, async () => {
  await withPage('fixture', { width: 390, height: 844, mobile: true }, async (page) => {
    await expectShown(page, '#compact-eyebrow', true);
    assert.equal(await page.text('#compact-eyebrow'), 'Temporary guild bank');
    await expectShown(page, '#title', true);
    assert.equal(await page.text('#title'), 'Zum Goldenen Hahn');
    await expectShown(page, '#compact-auction', true);
    assert.equal(await page.text('#compact-auction'), '5g 92s 40c');
    await expectShown(page, '#compact-coin', true);
    assert.equal(await page.text('#compact-coin'), '6g 13s 40c');
    await expectShown(page, '#chips', true);
    const row = await page.evaluate(
      `(() => { const chips = document.querySelector('#chips'); const tops = [...chips.querySelectorAll('button[data-type]')].map((b) => Math.round(b.getBoundingClientRect().top)); return { count: tops.length, rows: new Set(tops).size, overflowX: getComputedStyle(chips).overflowX, scrolls: chips.scrollWidth > chips.clientWidth }; })()`,
    );
    assert.equal(row.count, 11, 'eleven chips');
    assert.equal(row.rows, 1, 'chips sit in one row');
    assert.ok(['auto', 'scroll'].includes(row.overflowX), `overflow-x ${row.overflowX}`);
    assert.ok(row.scrolls, 'the row scrolls sideways');
    assert.equal(await page.shown('#vault-head'), false, 'no vault head');
    assert.equal(
      await page.evaluate(`document.querySelectorAll('#types, .types, .side').length`),
      0,
      'no type column and no side panel',
    );
    assert.equal(await page.shown('#panel'), false, 'no sheet before a tap');
    await page.touch(tile(2770), 'touchStart');
    await page.touch(tile(2770), 'touchEnd');
    await expectShown(page, '#panel', true);
    const sheet = await page.evaluate(
      `(() => { const el = document.querySelector('#panel'); const r = el.getBoundingClientRect(); return { position: getComputedStyle(el).position, bottom: r.bottom, height: innerHeight }; })()`,
    );
    assert.equal(sheet.position, 'fixed', 'the sheet is fixed');
    assert.ok(Math.abs(sheet.bottom - sheet.height) <= 1, 'the sheet sits at the bottom');
    assert.equal(await page.text('a#panel-name'), 'Copper Ore');
    assert.equal(
      await page.attr('a#panel-name', 'href'),
      'https://umbralmarket.com/forever/item/2770?region=eu&set=D&faction=horde',
    );
    assert.equal(await page.text('#panel-sub'), 'Common · Ore & Stone · Kupfererz');
    assert.equal(await page.evaluate(`document.querySelector('#panel-id')`), null, 'no Item row');
    assert.equal(await page.text('#panel-count'), '51');
    assert.equal(await page.text('#panel-where'), 'Bank 51');
    assert.equal(await page.text('#panel-auction-each'), '1s 40c');
    assert.equal(await page.text('#panel-auction-total'), '71s 40c');
    assert.equal(await page.attr('#panel-auction', 'data-chosen'), 'true', 'the chosen basis');
    assert.equal(await page.text('#panel-vendor-each'), '5c');
    assert.equal(await page.text('#panel-vendor-total'), '2s 55c');
    assert.equal(
      await page.attr('a#panel-wowhead', 'href'),
      'https://www.wowhead.com/forever/item=2770',
    );
    await expectShown(page, '#panel-close', true);
    assert.equal(await page.text('#panel-close'), 'Close');
    assert.equal(await page.text('a#panel-wowhead'), 'Open on Wowhead');
    await expectShown(page, 'a#panel-umbral', true);
    assert.equal(await page.text('a#panel-umbral'), 'Open on Umbral Market');
    assert.equal(
      await page.attr('a#panel-umbral', 'href'),
      'https://umbralmarket.com/forever/item/2770?region=eu&set=D&faction=horde',
    );
    await page.click('#panel-close');
    await expectShown(page, '#panel', false);
    assert.equal(await page.attr(tile(2770), 'aria-pressed'), 'false', 'Close releases');
    await page.click(tile(2770));
    await expectShown(page, '#panel', true);
    await page.press('Escape');
    await expectShown(page, '#panel', false);
    assert.equal(await page.attr(tile(2770), 'aria-pressed'), 'false', 'Escape releases');
  });
});

test('D11 empty vault', { skip }, async () => {
  await withPage('real', {}, async (page) => {
    assert.deepEqual(await page.bagIds(), []);
    await expectShown(page, '#empty', true);
    assert.equal(
      await page.text('#empty'),
      'The vault is empty. Mail items to Verwalter Bierfaust to stock it.',
    );
    await hasTexts(page, '#sum-stock', ['0 items', '0 units']);
    await hasTexts(page, '#sum-auction', ['0c', '0 of 0 items priced']);
    await hasTexts(page, '#sum-vendor', ['0c', '0 of 0 items priced']);
    await hasTexts(page, '#sum-coin', ['92c']);
    assert.ok(!String(await page.visibleText('body')).includes('Hearthstone'), 'no Hearthstone');
  });
});

test('D12 no third-party requests', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    assert.equal(await page.attr('meta[http-equiv="Content-Security-Policy"]', 'content'), CSP);
  });
  assert.ok(seen.length > 0, 'requests were recorded');
  assert.deepEqual(
    seen.filter(({ origin, url }) => !url.startsWith(`${origin}/`)),
    [],
  );
});

test('D13 fonts and look', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    /** @type {string[]} */
    const loaded = await page.evaluate(
      `document.fonts.ready.then(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))`,
    );
    for (const family of ['Barlow', 'Barlow Semi Condensed', 'Grenze Gotisch']) {
      assert.ok(loaded.includes(family), `${family} loaded; loaded: ${loaded.join(', ')}`);
    }
    assert.equal(await page.style('body', 'backgroundColor'), 'rgb(18, 16, 14)');
    assert.equal(await page.style('body', 'color'), 'rgb(241, 233, 218)');
    assert.match(String(await page.style('#title', 'fontFamily')), /^"Grenze Gotisch"/);
    assert.ok((await ring(page, tile(2770))).includes('rgb(74, 66, 56)'), 'quality 1 ring');
    assert.ok((await ring(page, tile(774))).includes('rgb(55, 217, 74)'), 'quality 2 ring');
    assert.ok((await ring(page, tile(11084))).includes('rgb(77, 155, 255)'), 'quality 3 ring');
    await page.click(tile(2770));
    assert.ok((await ring(page, tile(2770))).includes(GOLD), 'selected ring');
    const sizes = await page.evaluate(
      `(() => { const t = document.querySelector('#bag .item[data-id="2770"]'); const a = t.querySelector('img.icon').getBoundingClientRect(); const b = t.querySelector('.slot').getBoundingClientRect(); return [a.width, a.height, b.width, b.height]; })()`,
    );
    assert.deepEqual(sizes, [56, 56, 60, 60]);
  });
});

test('D14 keyboard and screen readers', { skip }, async () => {
  const groups = {
    basis: ['#basis-auction', '#basis-vendor'],
    view: ['#view-bag', '#view-list'],
    lang: ['#lang-en', '#lang-de'],
    chips: TYPES.map(([type]) => `#chips button[data-type="${type}"]`),
  };
  const off = (/** @type {number} */ n) => Array(n).fill('false');
  await withPage('fixture', {}, async (page) => {
    const value = (/** @type {string} */ selector) =>
      page.evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
    assert.deepEqual(await pressed(page, groups.basis), ['true', 'false']);
    assert.deepEqual(await pressed(page, groups.view), ['true', 'false']);
    assert.deepEqual(await pressed(page, groups.lang), ['true', 'false']);
    assert.deepEqual(await pressed(page, groups.chips), ['true', ...off(10)]);
    assert.equal(await page.attr('#type-select', 'aria-label'), 'Type');
    assert.equal(await page.attr('#sort-select', 'aria-label'), 'Sort');
    assert.deepEqual(
      await page.evaluate(
        `['#type-select', '#sort-select'].map((s) => document.querySelector(s).tagName)`,
      ),
      ['SELECT', 'SELECT'],
      'type and sort are native selects',
    );
    assert.ok(
      await page.evaluate(
        `[...document.querySelectorAll('#bag .item')].every((t) => t.tagName === 'BUTTON' && t.type === 'button')`,
      ),
      'each tile is a button',
    );
    assert.equal(await page.attr(tile(2770), 'aria-label'), 'Copper Ore, 51, 71s 40c');
    assert.equal(await page.attr(tile(4632), 'aria-label'), 'Ornate Bronze Lockbox, 1, n/a');
    await page.click('#basis-vendor');
    assert.deepEqual(await pressed(page, groups.basis), ['false', 'true']);
    await page.choose('#sort-select', 'name');
    assert.equal(await value('#sort-select'), 'name');
    await page.click('#chips button[data-type="cloth"]');
    assert.deepEqual(await pressed(page, groups.chips), ['false', 'true', ...off(9)]);
    assert.equal(await value('#type-select'), 'cloth');
    await page.click('#view-list');
    assert.deepEqual(await pressed(page, groups.view), ['false', 'true']);
  });
  await withPage('fixture', {}, async (page) => {
    await page.evaluate('document.activeElement?.blur(); true');
    let reachedSearch = false;
    /** @type {string | null} */
    let reachedTile = null;
    for (let step = 0; step < 150 && !(reachedSearch && reachedTile !== null); step++) {
      await page.press('Tab');
      const active = await page.evaluate(
        `(() => { const el = document.activeElement; return el ? { id: el.id, item: el.classList.contains('item'), dataId: el.getAttribute('data-id') } : null; })()`,
      );
      if (active?.id === 'search') {
        reachedSearch = true;
      }
      if (active?.item && reachedTile === null) {
        reachedTile = active.dataId;
        const outline = await page.evaluate(
          `(() => { const cs = getComputedStyle(document.activeElement); return [cs.outlineStyle, cs.outlineWidth, cs.outlineColor]; })()`,
        );
        assert.deepEqual(outline, ['solid', '2px', GOLD], 'focus outline of a tile');
        await page.press('Enter');
        const selected = tile(Number(reachedTile));
        assert.equal(await page.attr(selected, 'aria-pressed'), 'true', 'Enter pins the tile');
        const label = String(await page.attr(selected, 'aria-label'));
        assert.equal(await page.text('a#pin-name'), label.split(', ')[0]);
        await page.press('Enter');
        assert.equal(await page.attr(selected, 'aria-pressed'), 'false', 'Enter again releases');
      }
    }
    assert.ok(reachedSearch, 'Tab reaches the search box');
    assert.ok(reachedTile !== null, 'Tab reaches the tiles');
  });
  await withPage('slots', {}, async (page) => {
    assert.deepEqual(
      await page.evaluate(
        `[...document.querySelectorAll(${JSON.stringify(tile(2770))})].map((t) => t.getAttribute('aria-label'))`,
      ),
      ['Copper Ore, 20, 28s', 'Copper Ore, 20, 28s', 'Copper Ore, 11, 15s 40c'],
      'a stack tile is named by its stack',
    );
  });
});

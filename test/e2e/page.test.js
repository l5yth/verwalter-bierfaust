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
 * End-to-end checks D1 to D14 of ACCEPTANCE.md: the `fixture` and `real` sites,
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

/** Bag order by auction value: SPEC K4, ACCEPTANCE D2. */
const DEFAULT_ORDER = [
  11084, 249399, 2770, 286979, 6522, 248704, 2589, 2318, 1179, 774, 4238, 4632,
];

/** ACCEPTANCE D2: id, count on the icon (`null` for none), caption. */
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

/** ACCEPTANCE D4: type, label, count, value. */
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

/** The page's Content-Security-Policy: SPEC K9, ACCEPTANCE D12. */
const CSP = "default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'";

/** @type {Browser | undefined} */
let browser;
/** @type {Site | undefined} */
let fixture;
/** @type {Site | undefined} */
let real;
/** @type {string | undefined} */
let temp;
/** @type {{ origin: string, url: string }[]} Every request any page made, with its site. */
const seen = [];

if (browserPath === null && process.env.CI) {
  test('A6 a browser is on PATH', () => {
    assert.fail(NO_BROWSER);
  });
}

/** @type {Promise<void> | undefined} The start of the sites and the browser, once begun. */
let started;

/**
 * Build both sites, start their servers and launch the browser.
 *
 * @returns {Promise<void>} Resolves once all of them run.
 */
async function start() {
  if (browserPath === null) {
    throw new Error(NO_BROWSER);
  }
  temp = await makeTemp('bierfaust-e2e-');
  buildSite(join(REPO, 'test/fixtures/acceptance/inventory.json'), join(temp, 'fixture'));
  buildSite(join(REPO, 'test/fixtures/real-2026-12-11/inventory.json'), join(temp, 'real'));
  fixture = await serveSite(join(temp, 'fixture'));
  real = await serveSite(join(temp, 'real'));
  browser = await launchBrowser(browserPath);
}

/**
 * Start the sites and the browser on the first call; later calls share it.
 *
 * Tests reach it through `withPage`, so a run whose name pattern selects none
 * of this file's tests starts nothing. A file-level `before` hook runs even
 * then, and the `after` hook that stops the browser does not, so such a run
 * never ends (ACCEPTANCE, "Tests titled X").
 *
 * @returns {Promise<void>} Resolves once the sites and the browser run.
 */
function ready() {
  started ??= start();
  return started;
}

after(async () => {
  await browser?.close();
  await fixture?.close();
  await real?.close();
  if (temp !== undefined) {
    await rm(temp, { recursive: true, force: true });
  }
});

/**
 * Open a site in a fresh tab, run checks on it, and close it again, keeping
 * the requests it made for D12. The first call starts the sites and the
 * browser.
 *
 * @param {'fixture' | 'real'} name The site.
 * @param {Omit<PageOptions, 'url'>} options Viewport and language.
 * @param {(page: Page) => Promise<void>} checks The checks.
 * @returns {Promise<void>} Resolves when the checks pass.
 */
async function withPage(name, options, checks) {
  await ready();
  const site = name === 'fixture' ? fixture : real;
  if (browser === undefined || site === undefined) {
    throw new Error('the browser or the site did not start');
  }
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
 * Assert every row of the D6 table, the panel content of Copper Ore. D10
 * expects the same content in the bottom sheet of the narrow layout.
 *
 * @param {Page} page The page, with Copper Ore selected.
 * @returns {Promise<void>} Resolves when every row matches.
 */
async function copperOrePanel(page) {
  assert.equal(await page.text('a#panel-name'), 'Copper Ore');
  assert.equal(
    await page.attr('a#panel-name', 'href'),
    'https://umbralmarket.com/forever/item/2770',
  );
  assert.equal(await page.text('#panel-sub'), 'Common · Ore & Stone');
  assert.equal(await page.text('#panel-count'), '51');
  assert.equal(await page.text('#panel-where'), 'Bank 51');
  assert.equal(await page.text('#panel-id'), '2770');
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
}

/**
 * Assert that the page links to Umbral Market or Wowhead at least once and
 * that every such link has `rel="noopener noreferrer"` (D6).
 *
 * @param {Page} page The page.
 * @returns {Promise<void>} Resolves when every such link carries both words.
 */
async function safeLinks(page) {
  const rels = await page.evaluate(
    `[...document.querySelectorAll('a[href*="umbralmarket.com"], a[href*="wowhead.com"]')].map((a) => a.rel)`,
  );
  assert.ok(rels.length > 0, 'links to Umbral Market and Wowhead exist');
  for (const rel of rels) {
    const words = String(rel).split(/\s+/);
    assert.ok(words.includes('noopener') && words.includes('noreferrer'), `rel "${rel}"`);
  }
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
    for (const selector of [
      '#view-bag',
      '#sort-value',
      '#basis-auction',
      '#types button[data-type="all"]',
    ]) {
      assert.equal(await page.attr(selector, 'aria-pressed'), 'true', selector);
    }
    assert.equal(await page.text('#panel-hint'), 'Pick an item to see its count and value.');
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
        `document.querySelectorAll('#bag .item:not([data-id]), #bag .item[data-id=""]').length`,
      ),
      0,
      'no empty tile',
    );
  });
});

test('D3 sorting', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.click('#sort-count');
    assert.deepEqual(
      await page.bagIds(),
      [2770, 2589, 6522, 774, 1179, 2318, 249399, 11084, 286979, 248704, 4238, 4632],
    );
    await page.click('#sort-name');
    assert.deepEqual(
      await page.bagIds(),
      [2770, 6522, 249399, 1179, 11084, 2318, 4238, 2589, 774, 4632, 286979, 248704],
    );
    await page.click('#sort-quality');
    assert.deepEqual(
      await page.bagIds(),
      [11084, 286979, 249399, 248704, 774, 4632, 2770, 6522, 2589, 2318, 1179, 4238],
    );
    await page.click('#sort-value');
    await page.click('#basis-vendor');
    assert.deepEqual(
      await page.bagIds(),
      [2589, 2770, 774, 2318, 249399, 4238, 6522, 1179, 11084, 4632, 286979, 248704],
    );
    assert.ok((await ring(page, '#sum-vendor')).includes(GOLD), 'vendor tile is gold');
    assert.ok(!(await ring(page, '#sum-auction')).includes(GOLD), 'auction tile is not gold');
  });
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    await page.click('#sort-name');
    assert.deepEqual(
      await page.bagIds(),
      [6522, 1179, 249399, 11084, 286979, 2770, 2318, 4238, 2589, 774, 4632, 248704],
    );
  });
});

test('D4 type filter', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    const rows = await page.evaluate(
      `[...document.querySelectorAll('#types button[data-type]')].map((b) => [b.dataset.type, ...['.type-label', '.type-count', '.type-value'].map((s) => b.querySelector(s)?.textContent.trim() ?? null)])`,
    );
    assert.deepEqual(rows, TYPES);
    await page.click('#types button[data-type="other"]');
    assert.equal(await page.attr('#types button[data-type="other"]', 'aria-pressed'), 'true');
    assert.deepEqual(await page.bagIds(), [248704, 4238, 4632]);
    await hasTexts(page, '#sum-stock', ['12 items', '125 units']);
    await hasTexts(page, '#sum-auction', ['5g 92s 40c', '10 of 12 items priced']);
    await hasTexts(page, '#sum-vendor', ['10s 62c', '9 of 12 items priced']);
    await hasTexts(page, '#sum-coin', ['6g 13s 40c']);
  });
});

test('D5 search', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.fill('#search', 'linen');
    assert.deepEqual(await page.bagIds(), [2589, 4238]);
    await page.fill('#search', 'LINEN');
    assert.deepEqual(await page.bagIds(), [2589, 4238]);
    await page.fill('#search', 'xyz');
    assert.deepEqual(await page.bagIds(), []);
    await expectShown(page, '#empty', true);
    assert.equal(await page.text('#empty'), 'Nothing in the vault matches.');
    await page.fill('#search', '');
    await page.click('#types button[data-type="other"]');
    await page.fill('#search', 'linen');
    assert.deepEqual(await page.bagIds(), [4238]);
  });
  await withPage('fixture', { lang: 'de-DE' }, async (page) => {
    await page.fill('#search', 'leinen');
    assert.deepEqual(await page.bagIds(), [2589, 4238]);
  });
});

test('D6 item panel', { skip }, async () => {
  await withPage('fixture', {}, async (page) => {
    await page.click(tile(2770));
    await copperOrePanel(page);
    await page.click(tile(2589));
    assert.equal(await page.text('#panel-where'), 'Mail 15 · Void storage 5');
    await page.click(tile(774));
    assert.equal(await page.text('#panel-where'), 'Bank 10 · Bags 1');
    await page.click(tile(2318));
    assert.equal(await page.text('#panel-where'), 'On auction 9');
    await page.click(tile(4632));
    for (const selector of [
      '#panel-auction-each',
      '#panel-auction-total',
      '#panel-vendor-each',
      '#panel-vendor-total',
    ]) {
      assert.equal(await page.text(selector), 'n/a', selector);
    }
    await safeLinks(page);
    assert.equal(await page.style('#panel', 'position'), 'sticky');
    assert.equal(await page.style('#panel', 'top'), '16px');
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
      assert.equal(row.href, `https://umbralmarket.com/forever/item/${row.id}`);
    }
    await safeLinks(page);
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
    assert.equal(await page.text('a#panel-name'), 'Kupfererz');
    assert.equal(await page.text('#panel-sub'), 'Gewöhnlich · Erz & Stein');
    assert.equal(
      await page.attr('a#panel-wowhead', 'href'),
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
    assert.equal(await page.shown('#types'), false, 'no type column');
    assert.equal(await page.shown('#panel'), false, 'no side panel');
    await page.click(tile(2770));
    await expectShown(page, '#panel', true);
    const sheet = await page.evaluate(
      `(() => { const el = document.querySelector('#panel'); const r = el.getBoundingClientRect(); return { position: getComputedStyle(el).position, bottom: r.bottom, height: innerHeight }; })()`,
    );
    assert.equal(sheet.position, 'fixed', 'the sheet is fixed');
    assert.ok(Math.abs(sheet.bottom - sheet.height) <= 1, 'the sheet sits at the bottom');
    await copperOrePanel(page);
    await safeLinks(page);
    await expectShown(page, '#panel-close', true);
    assert.equal(await page.text('#panel-close'), 'Close');
    await page.click('#panel-close');
    await expectShown(page, '#panel', false);
    await page.click(tile(2770));
    await expectShown(page, '#panel', true);
    await page.press('Escape');
    await expectShown(page, '#panel', false);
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
    sort: ['#sort-value', '#sort-count', '#sort-name', '#sort-quality'],
    view: ['#view-bag', '#view-list'],
    lang: ['#lang-en', '#lang-de'],
    types: TYPES.map(([type]) => `#types button[data-type="${type}"]`),
    chips: TYPES.map(([type]) => `#chips button[data-type="${type}"]`),
  };
  const off = (/** @type {number} */ n) => Array(n).fill('false');
  await withPage('fixture', {}, async (page) => {
    assert.deepEqual(await pressed(page, groups.basis), ['true', 'false']);
    assert.deepEqual(await pressed(page, groups.sort), ['true', ...off(3)]);
    assert.deepEqual(await pressed(page, groups.view), ['true', 'false']);
    assert.deepEqual(await pressed(page, groups.lang), ['true', 'false']);
    assert.deepEqual(await pressed(page, groups.types), ['true', ...off(10)]);
    assert.deepEqual(await pressed(page, groups.chips), ['true', ...off(10)]);
    /** @type {{ tag: string, pressed: string | null }[]} */
    const tiles = await page.evaluate(
      `[...document.querySelectorAll('#bag .item')].map((t) => ({ tag: t.tagName, pressed: t.getAttribute('aria-pressed') }))`,
    );
    assert.equal(tiles.length, 12, 'twelve tiles');
    for (const t of tiles) {
      assert.deepEqual(t, { tag: 'BUTTON', pressed: 'false' }, 'each tile is an unpressed button');
    }
    assert.equal(await page.attr(tile(2770), 'aria-label'), 'Copper Ore, 51, 71s 40c');
    assert.equal(await page.attr(tile(4632), 'aria-label'), 'Ornate Bronze Lockbox, 1, n/a');
    await page.click('#basis-vendor');
    assert.deepEqual(await pressed(page, groups.basis), ['false', 'true']);
    await page.click('#sort-name');
    assert.deepEqual(await pressed(page, groups.sort), ['false', 'false', 'true', 'false']);
    await page.click('#types button[data-type="cloth"]');
    assert.deepEqual(await pressed(page, groups.types), ['false', 'true', ...off(9)]);
    assert.deepEqual(await pressed(page, groups.chips), ['false', 'true', ...off(9)]);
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
        assert.equal(await page.attr(selected, 'aria-pressed'), 'true', 'Enter selects the tile');
        const label = String(await page.attr(selected, 'aria-label'));
        assert.equal(await page.text('a#panel-name'), label.split(', ')[0]);
      }
    }
    assert.ok(reachedSearch, 'Tab reaches the search box');
    assert.ok(reachedTile !== null, 'Tab reaches the tiles');
  });
});

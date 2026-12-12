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
 * End-to-end checks of the item details, ND1 to ND8, on the site `text`: eight
 * items with Umbral's recorded answers of 2026-12-12, in headless Chromium
 * with the time zone Europe/Berlin. One check needs whole rows of tiles and a
 * scrollbar, and runs on the site `slots` in a browser of its own.
 *
 * @module test/e2e/details
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { findBrowser, NO_BROWSER, World } from './harness.js';

/** @typedef {import('./harness.js').Page} Page */

/** Skip reason when no browser is found; `false` when one is. */
const skip = findBrowser(process.env.PATH ?? '') === null ? NO_BROWSER : false;

/** The site of this file. */
const world = new World({
  text: { inventory: 'test/fixtures/text/inventory.json', fixtures: 'test/fixtures/text' },
});
after(() => world.close());

/** A site with whole rows of tiles, in a browser with classic scrollbars. */
const barred = new World(
  { slots: { inventory: 'test/fixtures/acceptance/inventory-slots.json' } },
  { scrollbars: true },
);
after(() => barred.close());

/** The phone the narrow checks run on. */
const PHONE = { width: 390, height: 844, mobile: true };

/** The pouch's Umbral Market page in the house of the prices, by language. */
const UMBRAL = {
  'en-US': 'https://umbralmarket.com/forever/item/4496?region=eu&set=D&faction=horde',
  'de-DE': 'https://umbralmarket.com/forever/de/item/4496?region=eu&set=D&faction=horde',
};

/** The pouch's Wowhead page, by language. */
const WOWHEAD = {
  'en-US': 'https://www.wowhead.com/forever/item=4496',
  'de-DE': 'https://www.wowhead.com/forever/de/item=4496',
};

/** Accessible name of the Umbral Market links, by language. */
const OPEN = { 'en-US': 'Open on Umbral Market', 'de-DE': 'Auf Umbral Market öffnen' };

/** The page's languages. */
const LANGS = /** @type {const} */ (['en-US', 'de-DE']);

/** The bag order of the site by auction value. */
const BAG = [286979, 263511, 4496, 248687, 4603, 2101, 1274, 765];

/** Widths of the wide layout the pinned line is measured at. */
const WIDTHS = [900, 1024, 1280, 1440];

/** @type {Map<number, { en: string[], de: string[] }>} The text of each item the build must write. */
const TEXT = new Map(
  JSON.parse(
    readFileSync(new URL('../fixtures/expected-stock-text.json', import.meta.url), 'utf8'),
  ).items.map((/** @type {any} */ item) => [item.id, item.text ?? { en: [], de: [] }]),
);

/**
 * The text of an item in a browser language.
 *
 * @param {number} id Item id.
 * @param {string} lang `en-US` or `de-DE`.
 * @returns {string[]} The lines.
 */
function textOf(id, lang) {
  return TEXT.get(id)?.[lang === 'de-DE' ? 'de' : 'en'] ?? [];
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
 * Assert that a link shows, leads to an address, opens a new tab and tells
 * the target nothing.
 *
 * @param {Page} page The page.
 * @param {string} selector CSS selector of the link.
 * @param {string} href The address.
 * @returns {Promise<void>} Resolves when it does.
 */
async function leadsTo(page, selector, href) {
  assert.equal(await page.shown(selector), true, `${selector} shows`);
  assert.equal(await page.attr(selector, 'href'), href, selector);
  assert.equal(await page.attr(selector, 'target'), '_blank', selector);
  assert.equal(await page.attr(selector, 'rel'), 'noopener noreferrer', selector);
}

/**
 * The tooltip as it stands: its lines, a value line as label and value, its
 * box, and the box of the tile it describes.
 *
 * @param {Page} page The page.
 * @returns {Promise<{ lines: string[], rect: any, tile: any }>} The tooltip.
 */
function readTip(page) {
  return page.evaluate(
    `(() => { const box = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }; const tip = document.querySelector('#tip'); return { lines: [...tip.children].map((c) => (c.children.length > 0 ? [...c.children].map((x) => x.textContent).join(' ') : c.textContent)), rect: box(tip), tile: box(document.querySelector('[aria-describedby="tip"]')) }; })()`,
  );
}

test('ND1 Umbral Market links', { skip }, async () => {
  for (const lang of LANGS) {
    await world.withPage('text', { lang }, async (page) => {
      await page.click(tile(4496));
      await leadsTo(page, 'a#pin-name', UMBRAL[lang]);
      await leadsTo(page, 'a#pin-umbral', UMBRAL[lang]);
      await leadsTo(page, 'a#pin-wowhead', WOWHEAD[lang]);
      assert.equal(await page.text('a#pin-umbral'), 'Umbral Market');
      assert.equal(await page.attr('a#pin-umbral', 'aria-label'), OPEN[lang]);
      await page.click('#view-list');
      await leadsTo(page, '#list tbody tr[data-id="4496"] a', UMBRAL[lang]);
      await leadsTo(page, 'a#umbral-link', 'https://umbralmarket.com/forever');
    });
    await world.withPage('text', { ...PHONE, lang }, async (page) => {
      await page.click(tile(4496));
      await leadsTo(page, 'a#panel-name', UMBRAL[lang]);
      await leadsTo(page, 'a#panel-umbral', UMBRAL[lang]);
      await leadsTo(page, 'a#panel-wowhead', WOWHEAD[lang]);
      assert.equal(await page.text('a#panel-umbral'), OPEN[lang]);
      assert.equal(
        await page.evaluate(`document.querySelector('#panel-wowhead').nextElementSibling.id`),
        'panel-umbral',
        'after the Wowhead link',
      );
    });
  }
  await world.withPage('text', {}, async (page) => {
    assert.equal(await page.text('a#umbral-link'), 'Data by Umbral Market');
  });
});

test('ND2 tooltip', { skip }, async () => {
  const meta = {
    'en-US': / · \d+ in stock$/,
    'de-DE': / · \d+ auf Lager$/,
  };
  const auction = { 'en-US': /^Auction /, 'de-DE': /^Auktion / };
  for (const lang of LANGS) {
    await world.withPage('text', { lang }, async (page) => {
      assert.deepEqual(await page.bagIds(), BAG);
      for (const id of BAG) {
        await page.hover(tile(id));
        const { lines, rect, tile: at } = await readTip(page);
        const from = lines.findIndex((line) => meta[lang].test(line)) + 1;
        const to = lines.findIndex((line) => auction[lang].test(line));
        assert.ok(from > 0 && to >= from, `${id}: ${lines.join(' | ')}`);
        assert.deepEqual(lines.slice(from, to), textOf(id, lang), `${id} ${lang}`);
        if (at.top - 16 >= rect.bottom - rect.top) {
          assert.ok(Math.abs(rect.bottom + 8 - at.top) <= 1, `${id} sits 8 px above its tile`);
        }
      }
    });
    for (const width of [900, 1440]) {
      await world.withPage('text', { lang, width, height: 500 }, async (page) => {
        for (const id of BAG) {
          await page.hover(tile(id));
          const { rect } = await readTip(page);
          const where = `${id} ${lang} ${width}: ${JSON.stringify(rect)}`;
          assert.ok(rect.left >= 0 && rect.right <= width, `inside the window's sides, ${where}`);
          assert.ok(rect.top >= 0 && rect.bottom <= 500, `inside its top and bottom, ${where}`);
        }
      });
    }
  }
  await world.withPage('text', {}, async (page) => {
    await page.hover(tile(4496));
    assert.equal((await readTip(page)).lines[3], '6 Slot Bag');
    await page.hover(tile(248687));
    assert.deepEqual((await readTip(page)).lines.slice(3, 8), [
      'Crafting Reagent',
      'Requires Level 10',
      'Use: Fill the crate with any bundle from the following list:',
      '- 10 Silver Ore',
      '- 20 Iron Ore',
    ]);
  });
});

test('ND2 the tooltip of the last column adds no sideways scroll', { skip }, async () => {
  for (const lang of LANGS) {
    for (const width of [900, 1280, 1440]) {
      await barred.withPage('slots', { lang, width }, async (page) => {
        const [last, bar] = await page.evaluate(
          `(() => { const tops = [...document.querySelectorAll('#bag .item')].map((t) => Math.round(t.getBoundingClientRect().top)); return [tops.filter((t) => t === tops[0]).length - 1, innerWidth - document.documentElement.clientWidth]; })()`,
        );
        assert.ok(bar > 0, 'the window has a classic scrollbar');
        await page.hover('#bag .item', last);
        const [right, needs, has] = await page.evaluate(
          `[document.querySelector('#tip').getBoundingClientRect().right, document.documentElement.scrollWidth, document.documentElement.clientWidth]`,
        );
        assert.ok(right <= has, `${lang} ${width}: ends at ${right} of ${has}`);
        assert.ok(needs <= has, `${lang} ${width}: the page needs ${needs} of ${has}`);
      });
    }
  }
});

test('ND3 pinned line', { skip }, async () => {
  await world.withPage('text', {}, async (page) => {
    await page.click(tile(4496));
    assert.equal(await page.text('#pin-sub'), 'Common · Other · Kleiner brauner Beutel');
    assert.equal(await page.text('#pin-text'), '6 Slot Bag');
    assert.equal(await page.shown('#pin-text'), true);
    const rows = await page.evaluate(
      `['#pin-name', '#pin-sub', '#pin-text'].map((s) => document.querySelector(s).getBoundingClientRect()).map((r) => [r.top, r.bottom])`,
    );
    assert.ok(rows[0][1] <= rows[1][0] + 1 && rows[1][1] <= rows[2][0] + 1, `in order: ${rows}`);
    const links = await page.evaluate(
      `['#pin-wowhead', '#pin-umbral'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.bottom]; })`,
    );
    assert.ok(Math.abs(links[0][0] - links[1][0]) <= 1, 'the links share a left edge');
    assert.ok(links[0][2] <= links[1][1] + 0.5, 'Wowhead stands above Umbral Market');
    await page.click(tile(248687));
    assert.equal(
      await page.text('#pin-text'),
      'Crafting Reagent · Requires Level 10 · Use: Fill the crate with any bundle from the following list: · 10 Silver Ore · 20 Iron Ore',
    );
    await page.click(tile(1274));
    assert.equal(await page.text('#pin-text'), '');
    await page.click(tile(263511));
    const cut = await page.evaluate(
      `(() => { const p = document.querySelector('#pin-text'); const cs = getComputedStyle(p); return [p.scrollWidth > p.clientWidth, cs.textOverflow, cs.whiteSpace]; })()`,
    );
    assert.deepEqual(cut, [true, 'ellipsis', 'nowrap']);
    await page.click('#view-list');
    await page.click('#list tbody tr[data-id="4496"] td:nth-child(3)');
    assert.equal(await page.text('#pin-text'), '6 Slot Bag', 'the list view pins it too');
    await page.click('#lang-de');
    assert.equal(await page.text('#pin-text'), '6 Platz Behälter');
  });
  for (const lang of LANGS) {
    for (const width of WIDTHS) {
      await world.withPage('text', { lang, width }, async (page) => {
        const read = () =>
          page.evaluate(
            `(() => { const box = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; }; const head = document.querySelector('#vault-head'); return { head: box(head), height: head.getBoundingClientRect().height, parts: [...document.querySelectorAll('#head-pin > *')].filter((el) => el.getClientRects().length > 0).map(box) }; })()`,
          );
        assert.equal((await read()).height, 76, `${lang} ${width} at rest`);
        for (const id of BAG) {
          await page.click(tile(id));
          const { head, height, parts } = await read();
          const where = `${lang} ${width} ${id}`;
          assert.equal(height, 76, `${where} pinned`);
          assert.equal(parts.length, 6, `${where}: item, three figures, links, release`);
          let edge = head[0];
          for (const [left, right, top, bottom] of parts) {
            assert.ok(left >= edge, `${where}: no overlap, ${JSON.stringify(parts)}`);
            assert.ok(right > left, `${where}: every part has room, ${JSON.stringify(parts)}`);
            assert.ok(top >= head[2] && bottom <= head[3], `${where}: inside the head`);
            edge = right;
          }
          assert.ok(edge <= head[1], `${where}: ends inside the head`);
        }
      });
    }
  }
});

/** A pinned line too full for its width: the prices each, and which of the figures it cuts. */
const CROWDED = /** @type {Array<[string, string, string, boolean[]]>} */ ([
  ['the places give way first', ' · 12g 34s 56k je Stück', '', [true, false, false]],
  [
    'the prices each follow',
    ' · 1234g 56s 78k je Stück',
    ' · 1234g 56s 78k je Stück',
    [true, true, true],
  ],
]);

test('ND3 an item in several places keeps its name', { skip }, async () => {
  for (const lang of LANGS) {
    await world.withPage('text', { lang, width: 900 }, async (page) => {
      await page.click(tile(263511));
      for (const [what, auction, vendor, cut] of CROWDED) {
        const texts = {
          '#pin-place': ' · Bank 240 · Taschen 60 · Post 40 · In Auktion 20',
          '#pin-auction-each': auction,
          '#pin-vendor-each': vendor,
        };
        const seen = await page.evaluate(
          `(() => { for (const [s, t] of Object.entries(${JSON.stringify(texts)})) document.querySelector(s).textContent = t; const box = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.right]; }; const head = document.querySelector('#vault-head'); const values = [...document.querySelectorAll('#head-pin .pin-value')]; return { name: document.querySelector('.pin-names').getBoundingClientRect().width, parts: [...document.querySelectorAll('#head-pin > *')].map(box), head: [...box(head), head.getBoundingClientRect().height], cut: values.map((v) => v.scrollWidth > v.clientWidth), ellipsis: values.map((v) => getComputedStyle(v).textOverflow) }; })()`,
        );
        const where = `${lang}, ${what}: ${JSON.stringify(seen)}`;
        assert.ok(seen.name >= 100, `the name keeps 100 px, ${where}`);
        assert.deepEqual(seen.cut, cut, `what is cut, ${where}`);
        assert.deepEqual(seen.ellipsis, Array(3).fill('ellipsis'), where);
        assert.equal(seen.head[2], 76, `one height, ${where}`);
        let edge = seen.head[0];
        for (const [left, right] of seen.parts) {
          assert.ok(left >= edge, `no overlap, ${where}`);
          edge = right;
        }
        assert.ok(edge <= seen.head[1], `inside the head, ${where}`);
      }
    });
  }
});

test('ND3 a finger gets the whole text in the pinned line', { skip }, async () => {
  for (const lang of LANGS) {
    const tablet = { width: 1180, height: 820, touch: true, lang };
    await world.withPage('text', tablet, async (page) => {
      const read = () =>
        page.evaluate(
          `(() => { const p = document.querySelector('#pin-text'); const r = p.getBoundingClientRect(); const h = document.querySelector('#vault-head').getBoundingClientRect(); return { height: h.height, whole: p.scrollWidth <= p.clientWidth && p.scrollHeight <= p.clientHeight, inside: r.bottom <= h.bottom, rows: Math.round(r.height / parseFloat(getComputedStyle(p).lineHeight)) }; })()`,
        );
      assert.equal((await read()).height, 76, `${lang} at rest`);
      for (const id of BAG) {
        await page.click(tile(id));
        const seen = await read();
        const where = `${id} ${lang}: ${JSON.stringify(seen)}`;
        assert.ok(seen.whole && seen.inside, `the whole text shows, ${where}`);
        assert.ok(seen.rows > 1 ? seen.height > 76 : seen.height === 76, `it grows, ${where}`);
        if (id === 263511) {
          assert.ok(seen.rows > 2, `the recipe takes several rows, ${where}`);
        }
      }
    });
  }
});

test('ND4 sheet', { skip }, async () => {
  for (const lang of LANGS) {
    await world.withPage('text', { ...PHONE, lang }, async (page) => {
      for (const id of BAG) {
        await page.click(tile(id));
        const lines = textOf(id, lang);
        assert.equal(await page.shown('#panel-text'), lines.length > 0, `${id} ${lang}`);
        assert.deepEqual(
          await page.evaluate(
            `[...document.querySelectorAll('#panel-text > *')].map((p) => p.textContent)`,
          ),
          lines,
          `${id} ${lang}`,
        );
        const sheet = await page.evaluate(
          `(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const p = document.querySelector('#panel'); return { high: p.getBoundingClientRect().height / innerHeight, overflow: getComputedStyle(p).overflowY, sub: r('#panel-sub').bottom, text: [r('#panel-text').top, r('#panel-text').bottom], count: r('#panel-count-label').top, close: [r('#panel-close').top >= p.getBoundingClientRect().top, r('#panel-close').bottom <= innerHeight] }; })()`,
        );
        assert.ok(sheet.high <= 0.75, `${id} ${lang}: at most three quarters, ${sheet.high}`);
        assert.equal(sheet.overflow, 'auto');
        assert.deepEqual(sheet.close, [true, true], `${id} ${lang}: Close in reach`);
        if (lines.length > 0) {
          assert.ok(sheet.sub <= sheet.text[0] && sheet.text[1] <= sheet.count, `${id}: between`);
        }
      }
    });
  }
});

test('ND4 the sheet opens at its top', { skip }, async () => {
  const small = { width: 390, height: 664, mobile: true, lang: 'de-DE' };
  await world.withPage('text', small, async (page) => {
    const scroll = () =>
      page.evaluate(
        `(() => { const p = document.querySelector('#panel'); p.scrollTop = p.scrollHeight; return p.scrollTop; })()`,
      );
    const top = () =>
      page.evaluate(
        `(() => { const p = document.querySelector('#panel'); const c = document.querySelector('#panel-close').getBoundingClientRect(); return [p.scrollTop, c.top >= p.getBoundingClientRect().top]; })()`,
      );
    await page.click(tile(263511));
    assert.ok((await scroll()) > 0, 'the recipe scrolls at this size');
    await page.click(tile(248687));
    assert.deepEqual(await top(), [0, true], 'another item starts at its top');
    await page.click(tile(263511));
    await scroll();
    await page.press('Escape');
    await page.click(tile(263511));
    assert.deepEqual(await top(), [0, true], 'so does the same one, opened again');
  });
});

test('ND5 the search does not read the text', { skip }, async () => {
  await world.withPage('text', {}, async (page) => {
    for (const [query, hits] of [
      ['slot', '0 of 8'],
      ['restores', '0 of 8'],
      ['behälter', '0 of 8'],
      ['pouch', '1 of 8'],
    ]) {
      await page.fill('#search', query);
      assert.equal(await page.text('#search-count'), hits, query);
    }
  });
});

test('ND6 widths', { skip }, async () => {
  for (const lang of LANGS) {
    await world.withPage('text', { lang }, async (page) => {
      for (const view of ['bag', 'list']) {
        await page.click(`#view-${view}`);
        for (const id of [286979, 263511]) {
          await page.click(view === 'bag' ? tile(id) : `#list tbody tr[data-id="${id}"]`);
          for (const width of [...WIDTHS, 1920]) {
            await page.resize(width, 900);
            const [needs, has] = await page.evaluate(
              '[document.documentElement.scrollWidth, innerWidth]',
            );
            assert.ok(needs <= has, `${lang} ${view} ${id} ${width}: ${needs} in ${has}`);
          }
        }
      }
    });
  }
});

test('ND8 footer links', { skip }, async () => {
  const lines = {
    'en-US':
      'Vendor prices: Umbral Market item data. Counts and coin: lagerbuch snapshot of 12 Dec 2026, 12:16.',
    'de-DE':
      'Händlerpreise: Gegenstandsdaten von Umbral Market. Anzahl und Münzen: lagerbuch-Stand vom 12. Dez. 2026, 12:16.',
  };
  const repo = { 'en-US': 'This page on GitHub', 'de-DE': 'Diese Seite auf GitHub' };
  for (const lang of LANGS) {
    await world.withPage('text', { lang }, async (page) => {
      assert.equal(await page.text('#footer-sources'), lines[lang]);
      assert.equal(await page.text('#footer-sources a'), 'lagerbuch');
      await leadsTo(page, '#footer-sources a', 'https://github.com/l5yth/lagerbuch');
      assert.equal(await page.text('.foot p:nth-child(3)'), repo[lang]);
      await leadsTo(page, '.foot p:nth-child(3) a', 'https://github.com/l5yth/verwalter-bierfaust');
      assert.equal(
        await page.evaluate(`document.querySelectorAll('.foot a').length`),
        3,
        'the credit, lagerbuch and the page',
      );
    });
  }
});

// Last, so it sees the requests of every test above.
test('ND7 no third-party requests', { skip }, async () => {
  await world.withPage('text', {}, async (page) => {
    await page.click(tile(4496));
  });
  const seen = [...world.seen, ...barred.seen];
  assert.ok(seen.length > 0, 'requests were recorded');
  assert.deepEqual(
    seen.filter(({ origin, url }) => !url.startsWith(`${origin}/`)),
    [],
  );
});

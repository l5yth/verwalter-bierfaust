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
 * @file Unit tests of the tooltip: where it goes, what it says, and when
 * the tiles show and hide it.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hostOf, start } from '../../../src/js/app.js';
import { findItem } from '../../../src/js/model.js';
import { fillTip, placeTip, tooltip } from '../../../src/js/tooltip.js';
import { FakeDocument, fakeWindow, fixtureStock } from '../../helpers/dom.js';

const { items } = fixtureStock();

/** A window of 1440 by 900, scrolled down 300 pixels. */
const VIEW = { width: 1440, height: 900, x: 0, y: 300, wide: true };

/**
 * A tile's box at a place on the screen.
 *
 * @param {number} left Left edge.
 * @param {number} top Top edge.
 * @returns {any} The box of a 60 by 60 tile.
 */
function at(left, top) {
  return { left, top, right: left + 60, bottom: top + 60, width: 60, height: 60 };
}

/**
 * The texts of the tooltip's lines, a value line as label and value.
 *
 * @param {any} tip The tooltip.
 * @returns {Array<string | string[]>} The lines.
 */
function lines(tip) {
  return tip.children.map((/** @type {any} */ line) =>
    line.classList.contains('tip-row')
      ? line.children.map((/** @type {any} */ c) => c.textContent)
      : line.textContent,
  );
}

/**
 * The tooltip of an item, filled in a fresh document.
 *
 * @param {number} id Item id.
 * @param {string} lang `en` or `de`.
 * @returns {any} The tooltip.
 */
function filled(id, lang) {
  const doc = new FakeDocument();
  const tip = doc.$('tip');
  fillTip(
    /** @type {any} */ (doc),
    /** @type {any} */ (tip),
    /** @type {any} */ (findItem(items, id)),
    lang,
  );
  return tip;
}

test('RD5 the tooltip sits centred above the tile, 8 px away', () => {
  assert.deepEqual(placeTip({ width: 200, height: 100 }, at(500, 400), VIEW), {
    left: 430,
    top: 592,
    below: false,
  });
});

test('RD5 without room above it goes below; it never leaves the window sideways', () => {
  assert.deepEqual(placeTip({ width: 200, height: 100 }, at(500, 20), VIEW), {
    left: 430,
    top: 388,
    below: true,
  });
  assert.equal(placeTip({ width: 200, height: 100 }, at(10, 400), VIEW).left, 8);
  assert.equal(placeTip({ width: 200, height: 100 }, at(1400, 400), VIEW).left, 1232);
});

test('RD5 the lines: both names, quality, type and stock, then both values', () => {
  const ore = filled(2770, 'en');
  assert.deepEqual(lines(ore), [
    'Copper Ore',
    'Kupfererz',
    'Common · Ore & Stone · 51 in stock',
    ['Auction', '71s 40c · 1s 40c each'],
    ['Vendor', '2s 55c · 5c each'],
  ]);
  assert.ok(ore.children[0].classList.contains('q1'));
  assert.ok(ore.children[3].classList.contains('first'), 'a rule above the values');
  const box = filled(4632, 'en');
  assert.deepEqual(lines(box), [
    'Ornate Bronze Lockbox',
    'Uncommon · Other · 1 in stock',
    ['Auction', 'n/a'],
    ['Vendor', 'n/a'],
  ]);
  assert.ok(box.children[0].classList.contains('q2'));
  assert.deepEqual(lines(filled(286979, 'en'))[3], ['Auction', '40s']);
  assert.deepEqual(lines(filled(2770, 'de')), [
    'Kupfererz',
    'Copper Ore',
    'Gewöhnlich · Erz & Stein · 51 auf Lager',
    ['Auktion', '71s 40k · 1s 40k je Stück'],
    ['Händler', '2s 55k · 5k je Stück'],
  ]);
});

test('RD5 show places and describes; hide hides; nothing in the narrow layout', () => {
  const doc = new FakeDocument();
  let view = { ...VIEW };
  const tips = tooltip(
    /** @type {any} */ (doc),
    () => view,
    () => 'en',
  );
  const tip = doc.$('tip');
  tip.hidden = true;
  tip.offsetWidth = 200;
  tip.offsetHeight = 100;
  const first = doc.createElement('button');
  first.rect = at(500, 400);
  const second = doc.createElement('button');
  second.rect = at(500, 20);
  const ore = /** @type {any} */ (findItem(items, 2770));
  tips.show(/** @type {any} */ (first), ore);
  assert.equal(tip.hidden, false);
  assert.deepEqual(tip.style, { visibility: '', left: '430px', top: '592px' });
  assert.equal(first.getAttribute('aria-describedby'), 'tip');
  tips.show(/** @type {any} */ (second), ore);
  assert.equal(tip.style.top, '388px');
  assert.ok(tip.classList.contains('below'));
  assert.equal(first.getAttribute('aria-describedby'), null);
  assert.equal(second.getAttribute('aria-describedby'), 'tip');
  tips.hide();
  assert.equal(tip.hidden, true);
  assert.equal(second.getAttribute('aria-describedby'), null);
  tips.hide();
  view = { ...VIEW, wide: false };
  tips.show(/** @type {any} */ (first), ore);
  assert.equal(tip.hidden, true, 'no tooltip in the narrow layout');
});

test('RD5 tiles show it for a mouse or a pen and for keyboard focus, not for touch', () => {
  const { window, document } = fakeWindow();
  start(hostOf(/** @type {any} */ (window)), fixtureStock());
  const tip = document.$('tip');
  const tile = document.$('bag').children[2];
  tile.dispatch('pointerenter', { pointerType: 'mouse' });
  assert.equal(tip.hidden, false);
  assert.equal(tip.children[0].textContent, 'Copper Ore');
  tile.dispatch('pointerleave');
  assert.equal(tip.hidden, true);
  tile.dispatch('pointerenter', { pointerType: 'pen' });
  assert.equal(tip.hidden, false);
  tile.dispatch('pointerleave');
  tile.dispatch('pointerenter', { pointerType: 'touch' });
  assert.equal(tip.hidden, true, 'never for a finger');
  tile.focus();
  tile.dispatch('focus');
  assert.equal(tip.hidden, true, 'not for focus from a click');
  tile.focusVisible = true;
  tile.dispatch('focus');
  assert.equal(tip.hidden, false, 'for keyboard focus');
  tile.dispatch('blur');
  assert.equal(tip.hidden, true);
  tile.dispatch('pointerenter', { pointerType: 'mouse' });
  document.dispatch('keydown', { key: 'Escape' });
  assert.equal(tip.hidden, true, 'Escape dismisses it');
  tile.dispatch('pointerenter', { pointerType: 'mouse' });
  document.$('basis-vendor').click();
  assert.equal(tip.hidden, true, 'a render hides it');
  document.dispatch('keydown', { key: 'Tab' });
});

test('RD5 the narrow layout shows no tooltip; the host reads the window', () => {
  const { window, document } = fakeWindow({ wide: false });
  const host = hostOf(/** @type {any} */ (window));
  // The window is 1440 px wide; its scrollbar takes 15 of them from the page.
  assert.deepEqual(host.viewport(), { width: 1425, height: 900, x: 0, y: 0, wide: false });
  start(host, fixtureStock());
  document.$('bag').children[2].dispatch('pointerenter', { pointerType: 'mouse' });
  assert.equal(document.$('tip').hidden, true);
});

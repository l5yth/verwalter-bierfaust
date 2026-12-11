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
 * @file Unit tests of the page's markup and style sheet: every id the
 * scripts use exists, the policy and links are as SPEC K9 asks, and the
 * page loads nothing from elsewhere.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { hostOf, start } from '../../../src/js/app.js';
import { fakeWindow, fixtureStock } from '../../helpers/dom.js';

const SRC = new URL('../../../src/', import.meta.url);
const html = readFileSync(new URL('index.html', SRC), 'utf8');
const css = readFileSync(new URL('style.css', SRC), 'utf8');

/** Ids declared in the markup. */
const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));

test('D12 the policy is exact and the markup has no inline script or style', () => {
  assert.match(
    html,
    /<meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'">/,
  );
  assert.doesNotMatch(html, /\sstyle=/);
  assert.doesNotMatch(html, /\son[a-z]+=/);
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][1], /type="module" src="js\/main\.js"/);
  assert.equal(scripts[0][2].trim(), '');
});

test('D12 markup and style sheet name no other origin but the outbound links', () => {
  const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  const remote = urls.filter((u) => /^[a-z]+:/i.test(u));
  assert.deepEqual([...new Set(remote)].sort(), [
    'https://umbralmarket.com/forever',
    'https://www.wowhead.com/forever',
  ]);
  assert.doesNotMatch(css, /url\(\s*["']?(?:https?:)?\/\//);
  assert.doesNotMatch(css, /@import/);
  for (const m of html.matchAll(/<a\s[^>]*>/g)) {
    assert.match(m[0], /rel="noopener noreferrer"/);
  }
});

test('every id the scripts ask for is in the markup, once', () => {
  const { window, document } = fakeWindow();
  const app = start(hostOf(/** @type {any} */ (window)), fixtureStock());
  app.update({ selected: 2770, view: 'list' });
  const missing = [...document.requested].filter((id) => !ids.has(id));
  assert.deepEqual(missing, []);
  const all = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(all.length, ids.size, 'no id twice');
});

test('the contract elements of the page exist', () => {
  for (const id of [
    'eyebrow',
    'title',
    'deposit',
    'banner',
    'lang-en',
    'lang-de',
    'compact',
    'compact-eyebrow',
    'compact-auction',
    'compact-coin',
    'sum-stock',
    'sum-auction',
    'sum-vendor',
    'sum-coin',
    'vault-heading',
    'snapshot',
    'search',
    'types',
    'chips',
    'bag',
    'list',
    'list-sums',
    'show-all',
    'empty',
    'panel',
    'panel-hint',
    'panel-name',
    'panel-wowhead',
    'panel-close',
    'footer-prices',
    'umbral-link',
    'footer-sources',
  ]) {
    assert.ok(ids.has(id), id);
  }
  assert.match(html, /<img id="banner" class="banner" src="img\/banner\.jpg" alt="[^"]+">/);
  assert.match(html, /<h1 id="title"/);
  assert.match(html, /<aside id="panel"/);
  assert.match(html, /<table id="list"/);
  assert.match(html, /<input id="search"/);
  for (const part of ['stock', 'auction', 'vendor', 'coin']) {
    for (const child of ['label', 'value', 'note']) {
      assert.match(html, new RegExp(`id="sum-${part}-${child}" class="sum-${child}"`));
    }
  }
});

test('D13 the style sheet loads every font file and sets the look', () => {
  const fonts = readdirSync(new URL('fonts/', SRC)).filter((f) => f.endsWith('.woff2'));
  assert.equal(fonts.length, 8);
  for (const font of fonts) {
    assert.ok(css.includes(`url("fonts/${font}")`), font);
  }
  for (const family of ['Barlow', 'Barlow Semi Condensed', 'Grenze Gotisch']) {
    assert.ok(css.includes(`font-family: "${family}";`), family);
  }
  assert.match(css, /body \{[^}]*background: #12100e;[^}]*color: #f1e9da;/);
  assert.match(css, /outline: 2px solid #e6b450;/);
  assert.match(css, /position: sticky;\s*top: 16px;/);
});

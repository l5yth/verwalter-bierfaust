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
 * @file Unit test of the entry module: it boots the page on `window`.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeWindow } from '../../helpers/dom.js';

test('main boots the page against the global window', async () => {
  const { window, document, requests } = fakeWindow();
  Object.defineProperty(globalThis, 'window', { value: window, configurable: true });
  await import('../../../src/js/main.js');
  for (let i = 0; i < 20 && document.body.dataset.ready !== 'true'; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.deepEqual(requests, ['data/stock.json']);
  assert.equal(document.body.dataset.ready, 'true');
});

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
 * @file Unit tests of the money and time formats (SPEC K5, K6).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatTime, full, parts, short, split, times } from '../../../src/js/format.js';

const EN = ['g', 's', 'c'];
const DE = ['g', 's', 'k'];

test('split breaks copper into gold, silver and copper', () => {
  assert.deepEqual(split(59240), [5, 92, 40]);
  assert.deepEqual(split(0), [0, 0, 0]);
});

test('parts leave out zero units and mark a missing price', () => {
  assert.deepEqual(parts(59240, EN, 'n/a'), { g: '5g', s: '92s', c: '40c', na: '' });
  assert.deepEqual(parts(4000, EN, 'n/a'), { g: '', s: '40s', c: '', na: '' });
  assert.deepEqual(parts(0, EN, 'n/a'), { g: '', s: '', c: '0c', na: '' });
  assert.deepEqual(parts(null, EN, 'n/a'), { g: '', s: '', c: '', na: 'n/a' });
});

test('full prints every unit that is not zero', () => {
  assert.equal(full(59240, EN, 'n/a'), '5g 92s 40c');
  assert.equal(full(61340, DE, 'k. A.'), '6g 13s 40k');
  assert.equal(full(1062, EN, 'n/a'), '10s 62c');
  assert.equal(full(30005, EN, 'n/a'), '3g 5c');
  assert.equal(full(4000, EN, 'n/a'), '40s');
  assert.equal(full(5, EN, 'n/a'), '5c');
  assert.equal(full(0, EN, 'n/a'), '0c');
  assert.equal(full(null, EN, 'n/a'), 'n/a');
});

test('short keeps the two highest units', () => {
  assert.equal(short(33975, EN, 'n/a'), '3g 39s');
  assert.equal(short(30000, EN, 'n/a'), '3g');
  assert.equal(short(7992, EN, 'n/a'), '79s 92c');
  assert.equal(short(4000, EN, 'n/a'), '40s');
  assert.equal(short(405, DE, 'k. A.'), '4s 5k');
  assert.equal(short(5, EN, 'n/a'), '5c');
  assert.equal(short(0, EN, 'n/a'), '0c');
  assert.equal(short(null, DE, 'k. A.'), 'k. A.');
});

test('times multiplies a price, and keeps a missing one missing', () => {
  assert.equal(times(140, 51), 7140);
  assert.equal(times(null, 3), null);
});

test('formatTime prints the snapshot and scan times in both languages', () => {
  const berlin = 'Europe/Berlin';
  assert.equal(formatTime('2026-12-11T10:31:04Z', 'en-GB', false, berlin), '11 Dec 2026, 11:31');
  assert.equal(formatTime('2026-12-11T11:00:00Z', 'en-GB', true, berlin), '11 Dec 2026, 12:00 CET');
  assert.equal(formatTime('2026-12-11T10:31:04Z', 'de-DE', false, berlin), '11. Dez. 2026, 11:31');
  assert.equal(
    formatTime('2026-12-11T11:00:00Z', 'de-DE', true, berlin),
    '11. Dez. 2026, 12:00 MEZ',
  );
  assert.equal(formatTime('2026-12-11T10:31:04Z', 'en-GB', false, 'UTC'), '11 Dec 2026, 10:31');
});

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
 * @file Unit tests of the drawn stand-ins for missing icons.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FALLBACK, GLYPHS, glyphPaths } from '../../../src/js/glyphs.js';
import { TYPES } from '../../../src/js/model.js';

test('every type has its own glyph of an area and lines', () => {
  for (const type of TYPES.filter((t) => t !== 'all')) {
    const paths = glyphPaths(type);
    assert.equal(paths.length, 2, type);
    assert.notEqual(paths, FALLBACK, type);
    for (const d of paths) assert.match(d, /^M[\d. ]/, type);
  }
  assert.equal(Object.keys(GLYPHS).length, 10);
});

test('an unknown type gets the fallback glyph', () => {
  assert.equal(glyphPaths('mount'), FALLBACK);
});

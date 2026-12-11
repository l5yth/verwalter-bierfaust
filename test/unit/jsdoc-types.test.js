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

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closingBrace, handlers, parses, simplifyTypes } from '../../scripts/jsdoc-types.mjs';

test('parses accepts JSDoc types and rejects TypeScript-only ones', () => {
  assert.equal(parses('Promise<Response>'), true);
  assert.equal(parses('{a: string, b: number}'), true);
  assert.equal(parses("import('./model.js').State"), false);
  assert.equal(parses('(url: string) => void'), false);
  assert.equal(parses('readonly string[]'), false);
});

test('closingBrace counts nested braces and reports a missing one', () => {
  assert.equal(closingBrace('{a: {b: 1}} x', 1), 10);
  assert.equal(closingBrace('{a: {b: 1} x', 1), -1);
});

test('simplifyTypes replaces only the types JSDoc cannot parse', () => {
  const comment = [
    '/**',
    " * @typedef {import('./model.js').State} State",
    ' * @property {(change: Partial<State>) => void} update Change choices.',
    ' * @property {readonly string[]} languages Languages.',
    ' * @param {{ a: string, b: { c: number } }} options Options.',
    ' * @returns {Promise<Response>} The answer, see {@link State}.',
    ' * @see {@link State}',
    ' */',
  ].join('\n');
  const expected = [
    '/**',
    ' * @typedef {*} State',
    ' * @property {*} update Change choices.',
    ' * @property {*} languages Languages.',
    ' * @param {{ a: string, b: { c: number } }} options Options.',
    ' * @returns {Promise<Response>} The answer, see {@link State}.',
    ' * @see {@link State}',
    ' */',
  ].join('\n');
  assert.equal(simplifyTypes(comment), expected);
});

test('simplifyTypes leaves a type without its closing brace alone', () => {
  assert.equal(
    simplifyTypes('/** @param {(a: string) => void */'),
    '/** @param {(a: string) => void */',
  );
});

test('simplifyTypes skips a tag that sits inside a type it already replaced', () => {
  assert.equal(simplifyTypes('/** @type {(a: { @x {y} }) => void} */'), '/** @type {*} */');
});

test('the jsdocCommentFound handler rewrites the comment in place', () => {
  const event = { comment: '/** @type {readonly string[]} */' };
  handlers.jsdocCommentFound(event);
  assert.equal(event.comment, '/** @type {*} */');
});

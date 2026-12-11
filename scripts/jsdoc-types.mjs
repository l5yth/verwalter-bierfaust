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
 * JSDoc plugin, loaded through `jsdoc.json`. The sources write types in the
 * TypeScript dialect that `tsc --checkJs` reads (`import()` types, arrow
 * function types, `readonly`), which the type parser of JSDoc 4 rejects.
 * Before JSDoc reads a comment, every tag type it cannot parse becomes `*`,
 * so `jsdoc -X` reports names, kinds and descriptions for the docs gate.
 * The sources themselves are not changed.
 *
 * @module jsdoc-types
 */

import { createRequire } from 'node:module';

/**
 * The type parser JSDoc itself uses; a dependency of `jsdoc`.
 *
 * @type {{ parse: (expression: string, options: { jsdoc: boolean }) => unknown }}
 */
const catharsis = createRequire(import.meta.url)('catharsis');

/** A block tag followed by the opening brace of its type. */
const TYPED_TAG = /@\w+[ \t]*\{/g;

/**
 * Whether the JSDoc type parser accepts a type expression.
 *
 * @param {string} expression The text between the braces.
 * @returns {boolean} `true` when JSDoc can parse it.
 */
export function parses(expression) {
  try {
    catharsis.parse(expression, { jsdoc: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Find the brace that closes the one before `start`, counting nested braces.
 *
 * @param {string} text The comment.
 * @param {number} start Index just after the opening brace.
 * @returns {number} Index of the closing brace, or -1 when there is none.
 */
export function closingBrace(text, start) {
  let depth = 1;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === '{') {
      depth += 1;
    } else if (text[index] === '}') {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return -1;
}

/**
 * Replace every tag type that JSDoc cannot parse with `*`. Inline tags such
 * as `{@link x}` and types JSDoc can parse stay as they are.
 *
 * @param {string} comment A doc comment, delimiters included.
 * @returns {string} The comment with parseable types only.
 */
export function simplifyTypes(comment) {
  let out = '';
  let from = 0;
  for (const match of comment.matchAll(TYPED_TAG)) {
    const open = match.index + match[0].length;
    if (open < from) {
      continue;
    }
    const close = closingBrace(comment, open);
    const expression = close === -1 ? '' : comment.slice(open, close);
    if (close === -1 || expression.startsWith('@') || parses(expression)) {
      continue;
    }
    out += `${comment.slice(from, open)}*`;
    from = close;
  }
  return out + comment.slice(from);
}

/**
 * The JSDoc event that carries a comment before JSDoc parses it.
 *
 * @typedef {object} CommentEvent
 * @property {string} comment The comment text; a handler may replace it.
 */

/** Event handlers JSDoc calls while it reads the sources. */
export const handlers = {
  /**
   * Simplify the types of a comment before JSDoc parses its tags.
   *
   * @param {CommentEvent} event The comment JSDoc found.
   */
  jsdocCommentFound(event) {
    event.comment = simplifyTypes(event.comment);
  },
};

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
 * Drawn stand-ins for items without an icon, from the design's glyphs: one
 * per type, each an area path and a line path on a 24 by 24 grid.
 *
 * @module glyphs
 */

/** Glyph paths by type key: the filled area, then the lines. */
export const GLYPHS = {
  cloth: [
    'M6 7H17C19 7 20 9 20 11.5C20 14 19 16 17 16H12V19.5H6V16C4.6 16 4 14 4 11.5C4 9 4.6 7 6 7Z',
    'M17 7C15.4 7 14.8 9 14.8 11.5C14.8 14 15.4 16 17 16M6 16H12',
  ],
  leather: [
    'M8 4L10 6H14L16 4L18.5 7L16 9V14L19.5 17.5L17 20L14 18H10L7 20L4.5 17.5L8 14V9L5.5 7Z',
    'M12 9V15',
  ],
  herb: ['M5 19C5 10 10 5 19 5C19 14 14 19 5 19Z', 'M5 19L15 9M10 14V10.5M12.5 11.5H16'],
  ore: ['M4 16L7 8L13 5L20 10L19 17L11 20Z', 'M7 8L12 12L20 10M12 12L11 20'],
  gem: ['M7 5H17L21 10L12 20L3 10Z', 'M3 10H21M9 10L12 20L15 10L12 5L9 10'],
  ench: ['M12 3L16.5 9L14 21H10L7.5 9Z', 'M7.5 9L12 11L16.5 9M12 11V21'],
  meat: [
    'M13.5 3.5C17.6 3.5 20.5 6.4 20.5 10.2C20.5 14.2 17 16.8 13 16.2C12 16 11.2 15.7 10.4 15.2L8.6 17C9.3 18.6 7.7 20 6.4 19C5 19.8 3.8 18.2 4.8 17.2C3.8 15.8 5.6 14.4 7 15.2L8.6 13.6C7.4 12.4 6.9 11 6.9 9.6C6.9 6.2 9.6 3.5 13.5 3.5Z',
    'M12.6 7.4A3 3 0 0 1 16.4 10',
  ],
  cons: [
    'M10 3.5H14V8.5L18 16A3.6 3.6 0 0 1 14.8 20.5H9.2A3.6 3.6 0 0 1 6 16L10 8.5Z',
    'M8.6 3.5H15.4M7.6 14.2H16.4',
  ],
  gear: ['M12 3L19 6V12C19 16.5 16 19.4 12 21C8 19.4 5 16.5 5 12V6Z', 'M12 7.5V16.5M8.4 11H15.6'],
  other: ['M4 8H20V20H4Z', 'M3 8H21M4 13H20M9.4 8V20M14.6 8V20'],
};

/** The glyph of a type the page does not know: a tag. */
export const FALLBACK = ['M4 12L12 4H20V12L12 20Z', 'M15.9 8H16.1'];

/**
 * The glyph paths of a type.
 *
 * @param {string} type Type key.
 * @returns {string[]} The area path and the line path.
 */
export function glyphPaths(type) {
  return /** @type {Record<string, string[]>} */ (GLYPHS)[type] ?? FALLBACK;
}

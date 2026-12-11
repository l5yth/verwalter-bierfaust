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
 * The item types of the type filter (SPEC K8): item class, subclass and icon
 * name decide, and the first matching rule wins.
 *
 * @module build/types
 */

/**
 * One of the type keys the page knows: `cloth`, `leather`, `herb`, `ore`,
 * `gem`, `ench`, `meat`, `cons`, `gear` or `other`.
 *
 * @typedef {string} ItemType
 */

/**
 * The type of an item (SPEC K8, first match).
 *
 * @param {number | null | undefined} cls Item class, or `undefined` without tooltip data.
 * @param {number | null | undefined} sub Item subclass.
 * @param {string | null | undefined} icon Icon name.
 * @returns {ItemType} The type key.
 */
export function typeOf(cls, sub, icon) {
  if (cls === undefined || cls === null) {
    return 'other';
  }
  const name = icon ?? '';
  const trade = cls === 7;
  if (trade && sub === 5) {
    return 'cloth';
  }
  if (trade && sub === 6) {
    return 'leather';
  }
  if (trade && sub === 9) {
    return 'herb';
  }
  if (trade && sub === 7) {
    return 'ore';
  }
  if (
    cls === 3 ||
    (trade && sub === 4) ||
    (trade && sub === 11 && name.startsWith('inv_misc_gem_'))
  ) {
    return 'gem';
  }
  if (trade && sub === 12) {
    return 'ench';
  }
  const meatIcon = name.startsWith('inv_misc_monsterhead_') || name.startsWith('inv_misc_fish_');
  if ((trade && sub === 8) || ((cls === 0 || trade) && meatIcon)) {
    return 'meat';
  }
  if (cls === 0 && sub !== 8) {
    return 'cons';
  }
  if (cls === 2 || cls === 4) {
    return 'gear';
  }
  return 'other';
}

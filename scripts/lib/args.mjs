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
 * Command-line arguments of `scripts/build.mjs` (SPEC K17).
 *
 * @module build/args
 */

import { parseArgs } from 'node:util';
import { UsageError } from './errors.mjs';

/**
 * What one build reads and writes.
 *
 * @typedef {object} BuildOptions
 * @property {string} inventory The lagerbuch snapshot.
 * @property {string} config The bank configuration.
 * @property {string | null} fixtures Folder that answers every request, or `null` for the network.
 * @property {string} out Folder the site goes to.
 * @property {string} cache Folder for cached tooltips and icons (network only).
 */

/** The usage line printed with a wrong argument. */
export const USAGE =
  'usage: node scripts/build.mjs [--inventory FILE] [--config FILE] [--fixtures DIR] [--out DIR] [--cache DIR]';

/**
 * Read the build options from the command line.
 *
 * @param {string[]} argv Arguments after the script name.
 * @returns {BuildOptions} The options, with the defaults of SPEC K17 filled in.
 * @throws {UsageError} On an unknown option, a missing value or a positional argument.
 */
export function parseBuildArgs(argv) {
  /** @type {Record<string, string | boolean | undefined>} */
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        inventory: { type: 'string' },
        config: { type: 'string' },
        fixtures: { type: 'string' },
        out: { type: 'string' },
        cache: { type: 'string' },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (error) {
    throw new UsageError(`${/** @type {Error} */ (error).message}; ${USAGE}`);
  }
  return {
    inventory: String(values.inventory ?? 'data/inventory.json'),
    config: String(values.config ?? 'bank.json'),
    fixtures: values.fixtures === undefined ? null : String(values.fixtures),
    out: String(values.out ?? '_site'),
    cache: String(values.cache ?? '.cache'),
  };
}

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
 * The two files the build reads: `bank.json` (SPEC K12) and the lagerbuch
 * snapshot, which it refuses unless it holds the banker and no one else
 * (SPEC K2).
 *
 * @module build/input
 */

import { readFile } from 'node:fs/promises';
import { BuildError } from './errors.mjs';

/**
 * The bank this site shows (`bank.json`).
 *
 * @typedef {object} BankConfig
 * @property {string} banker Name of the banker character.
 * @property {string} realm Realm of the banker, as lagerbuch writes it.
 * @property {string} region Region of the auction houses, such as `eu`.
 * @property {string} ruleset Ruleset whose auction house prices the stock, such as `rp`.
 * @property {string} city Where the banker keeps the bank.
 */

/**
 * One item entry of a lagerbuch character.
 *
 * @typedef {object} InventoryItem
 * @property {number} id Item id.
 * @property {string} name Item name as the game client wrote it.
 * @property {number} quality Quality, 0 (poor) to 5 and above.
 * @property {boolean} [bound] Whether the item is bound.
 * @property {number} count Units in all places together.
 * @property {Record<string, number>} [where] Units per place.
 */

/**
 * One character of a lagerbuch snapshot.
 *
 * @typedef {object} Character
 * @property {string} name Character name.
 * @property {string} realm Realm name.
 * @property {string} [guild] Guild name.
 * @property {string} faction `Horde`, `Alliance` or `Neutral`.
 * @property {number} [money] Coin in copper; absent with `--no-money`.
 * @property {InventoryItem[]} items Item entries.
 */

/**
 * The part of a snapshot the build uses.
 *
 * @typedef {object} Snapshot
 * @property {Character} banker The banker's character.
 * @property {string | null} snapshot When the snapshot was taken (ISO 8601), if known.
 */

/** The keys `bank.json` must hold, each a non-empty string. */
export const CONFIG_KEYS = /** @type {const} */ (['banker', 'realm', 'region', 'ruleset', 'city']);

/**
 * Read and parse a JSON file.
 *
 * @param {string} path File to read.
 * @returns {Promise<any>} The parsed value.
 * @throws {BuildError} When the file cannot be read or is not JSON.
 */
export async function readJsonFile(path) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    throw new BuildError(`${path} cannot be read`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new BuildError(`${path} is not JSON`);
  }
}

/**
 * Read `bank.json`.
 *
 * @param {string} path The configuration file.
 * @returns {Promise<BankConfig>} The configuration.
 * @throws {BuildError} When the file is unreadable, not JSON, or lacks a key.
 */
export async function readConfig(path) {
  const data = await readJsonFile(path);
  for (const key of CONFIG_KEYS) {
    if (typeof data?.[key] !== 'string' || data[key] === '') {
      throw new BuildError(`${path}: ${key} missing`);
    }
  }
  return {
    banker: data.banker,
    realm: data.realm,
    region: data.region,
    ruleset: data.ruleset,
    city: data.city,
  };
}

/**
 * Whether a value looks like a lagerbuch character the build can use.
 *
 * @param {any} character A value from `characters`.
 * @returns {boolean} `true` when it has a faction and an item list.
 */
function usableCharacter(character) {
  return typeof character.faction === 'string' && Array.isArray(character.items);
}

/**
 * Read the lagerbuch snapshot and pick the banker out of it.
 *
 * @param {string} path The snapshot file.
 * @param {BankConfig} bank Who the banker is.
 * @returns {Promise<Snapshot>} The banker and the snapshot time.
 * @throws {BuildError} When the file is not JSON, its format is not 1, the
 *   banker is missing, or any other character is present (SPEC K2).
 */
export async function readInventory(path, bank) {
  const data = await readJsonFile(path);
  if (data?.format !== 1) {
    throw new BuildError(`${path}: format ${data?.format} is not 1`);
  }
  /** @type {any[]} */
  const characters = Array.isArray(data.characters) ? data.characters : [];
  const banker = characters.find((c) => c?.name === bank.banker && c?.realm === bank.realm);
  if (banker === undefined) {
    throw new BuildError(`${path}: no character ${bank.banker}-${bank.realm}`);
  }
  const others = characters.filter((c) => c !== banker).map((c) => `${c?.name}-${c?.realm}`);
  if (others.length > 0) {
    throw new BuildError(`${path}: other characters present: ${others.join(', ')}`);
  }
  if (!usableCharacter(banker)) {
    throw new BuildError(`${path}: ${bank.banker}-${bank.realm} has no faction or no items`);
  }
  return { banker, snapshot: typeof data.snapshot === 'string' ? data.snapshot : null };
}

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
 * One build: read the snapshot, price its stock, write the site.
 *
 * @module build/build
 */

import { parseBuildArgs } from './args.mjs';
import { BuildError, messageOf, UsageError } from './errors.mjs';
import { readConfig, readInventory } from './input.mjs';
import { cachedTransport, fixtureTransport, networkFetcher } from './net.mjs';
import { assertReplaceable, writeSite } from './site.mjs';
import { holdings, stockItem } from './stock.mjs';
import {
  chooseSet,
  housesUrl,
  iconUrl,
  itemsUrl,
  parseJson,
  readItems,
  readTooltip,
  tooltipUrl,
  unexpected,
} from './umbral.mjs';

/**
 * @typedef {import('./args.mjs').BuildOptions} BuildOptions
 * @typedef {import('./net.mjs').Transport} Transport
 * @typedef {import('./net.mjs').FetchFunction} FetchFunction
 * @typedef {import('./net.mjs').SleepFunction} SleepFunction
 * @typedef {import('./umbral.mjs').Tooltip} Tooltip
 * @typedef {import('./stock.mjs').TooltipPair} TooltipPair
 */

/**
 * What a build needs from the outside world; the tests pass fakes.
 *
 * @typedef {object} BuildDeps
 * @property {FetchFunction} fetch Sends a request (network builds only).
 * @property {SleepFunction} sleep Waits before a retry.
 * @property {() => number} now The time, in milliseconds since 1970.
 * @property {(line: string) => void} stdout Prints a line of output.
 * @property {(line: string) => void} stderr Prints a line of error output.
 * @property {string} src Folder of the page, copied into the site unchanged.
 */

/**
 * What a build did.
 *
 * @typedef {object} BuildResult
 * @property {number} items Items in `stock.json`.
 * @property {number} requests Requests made; fixture files read count as requests.
 */

/** Tooltips of an item Umbral does not know. */
const NO_TOOLTIPS = /** @type {TooltipPair} */ ({ en: null, de: null });

/**
 * Ask for a URL that must answer 200.
 *
 * @param {Transport} transport Where to ask.
 * @param {string} url The URL.
 * @returns {Promise<Buffer>} The body.
 * @throws {BuildError} On any other status.
 */
async function expectOk(transport, url) {
  const answer = await transport.get(url);
  if (answer.status !== 200) {
    throw new BuildError(`GET ${url} answered ${answer.status}`);
  }
  return answer.body;
}

/**
 * Ask for a tooltip through the cache; a 404 means Umbral has none.
 *
 * @param {Transport} transport Where to ask.
 * @param {number} id Item id.
 * @param {string} loc Language.
 * @returns {Promise<Tooltip | null>} The tooltip, or `null` on 404.
 * @throws {BuildError} On any status but 200 and 404, or a tooltip of the wrong shape.
 */
async function fetchTooltip(transport, id, loc) {
  const url = tooltipUrl(id, loc);
  const answer = await transport.cached(`tooltip-${id}-${loc}`, url);
  if (answer.status === 404) {
    return null;
  }
  if (answer.status !== 200) {
    throw new BuildError(`GET ${url} answered ${answer.status}`);
  }
  return readTooltip(url, parseJson(url, answer.body));
}

/**
 * Ask for an icon through the cache; a 404 means there is none.
 *
 * @param {Transport} transport Where to ask.
 * @param {string} region Region of the icon server.
 * @param {string} icon Icon name.
 * @returns {Promise<Buffer | null>} The JPEG, or `null` on 404.
 * @throws {BuildError} On any status but 200 and 404, or a body that is no JPEG.
 */
async function fetchIcon(transport, region, icon) {
  const url = iconUrl(region, icon);
  const answer = await transport.cached(`icon-${icon}`, url);
  if (answer.status === 404) {
    return null;
  }
  if (answer.status !== 200) {
    throw new BuildError(`GET ${url} answered ${answer.status}`);
  }
  if (answer.body[0] !== 0xff || answer.body[1] !== 0xd8) {
    throw unexpected(url);
  }
  return answer.body;
}

/**
 * Run one build.
 *
 * @param {BuildOptions} options What to read and where to write.
 * @param {BuildDeps} deps The outside world.
 * @returns {Promise<BuildResult>} What the build did.
 * @throws {BuildError} On a refusal or a failure; the output folder is then unchanged.
 */
export async function runBuild(options, deps) {
  const bank = await readConfig(options.config);
  const { banker, snapshot, emptySlots } = await readInventory(options.inventory, bank);
  await assertReplaceable(options.out);
  const transport =
    options.fixtures === null
      ? cachedTransport(networkFetcher(deps), { dir: options.cache, now: deps.now })
      : fixtureTransport(options.fixtures);
  const faction = banker.faction.toLowerCase();

  const housesAt = housesUrl(bank.region);
  const houses = parseJson(housesAt, await expectOk(transport, housesAt));
  const { set, house } = chooseSet(housesAt, houses, bank, faction);
  const itemsAt = itemsUrl(bank.region, set, faction);
  const prices = readItems(itemsAt, parseJson(itemsAt, await expectOk(transport, itemsAt)));

  const held = holdings(banker.items);
  /** @type {Map<number, TooltipPair>} */
  const tips = new Map();
  for (const { item } of held) {
    if (!tips.has(item.id)) {
      const en = await fetchTooltip(transport, item.id, 'en');
      const de = await fetchTooltip(transport, item.id, 'de');
      tips.set(item.id, { en, de });
    }
  }
  /** @type {Map<string, Buffer>} */
  const icons = new Map();
  /** @type {Set<string>} */
  const asked = new Set();
  for (const { item } of held) {
    const icon = tips.get(item.id)?.en?.icon ?? null;
    if (icon !== null && !asked.has(icon)) {
      asked.add(icon);
      const bytes = await fetchIcon(transport, bank.region, icon);
      if (bytes !== null) {
        icons.set(icon, bytes);
      }
    }
  }

  const names = new Set(icons.keys());
  const items = held.map((holding) =>
    stockItem(holding, tips.get(holding.item.id) ?? NO_TOOLTIPS, names, prices.auction),
  );
  const stock = {
    format: 1,
    banker: banker.name,
    realm: banker.realm,
    guild: banker.guild ?? null,
    faction: banker.faction,
    city: bank.city,
    snapshot,
    coin: typeof banker.money === 'number' ? banker.money : null,
    // Left out, not null, when unknown: format 1 readers never saw the key.
    ...(emptySlots === null ? {} : { emptySlots }),
    prices: { region: bank.region, ruleset: bank.ruleset, set, faction, house, scan: prices.scan },
    items,
  };
  await writeSite(options.out, {
    src: deps.src,
    stockJson: `${JSON.stringify(stock, null, 2)}\n`,
    icons,
  });
  return { items: items.length, requests: transport.requests() };
}

/**
 * The command line: parse the arguments, build, and report.
 *
 * @param {string[]} argv Arguments after the script name.
 * @param {BuildDeps} deps The outside world.
 * @returns {Promise<number>} Exit code: 0 built, 1 refused or failed, 2 wrong arguments.
 */
export async function main(argv, deps) {
  try {
    const options = parseBuildArgs(argv);
    const result = await runBuild(options, deps);
    deps.stdout(`build: ${options.out}: ${result.items} items, ${result.requests} requests`);
    return 0;
  } catch (error) {
    deps.stderr(`build: ${messageOf(error)}`);
    return error instanceof UsageError ? 2 : 1;
  }
}

/**
 * The real outside world.
 *
 * @param {string} src Folder of the page.
 * @returns {BuildDeps} Global fetch, timers, clock and the standard streams.
 */
export function defaultDeps(src) {
  return {
    fetch: (url, init) => globalThis.fetch(url, init),
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    now: () => Date.now(),
    stdout: (line) => process.stdout.write(`${line}\n`),
    stderr: (line) => process.stderr.write(`${line}\n`),
    src,
  };
}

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
 * Where the build gets its data: from fixture files (SPEC K17) or over the
 * network, one request at a time, with the User-Agent, the one retry and the
 * 30-day cache of SPEC K7.
 *
 * @module build/net
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BuildError, messageOf } from './errors.mjs';

/**
 * An answer to one request.
 *
 * @typedef {object} Answer
 * @property {number} status HTTP status; 404 for a missing fixture file.
 * @property {Buffer} body The body.
 */

/**
 * Asks for URLs, uncached.
 *
 * @typedef {object} Fetcher
 * @property {(url: string) => Promise<Answer>} get Ask for a URL.
 * @property {() => number} requests How many requests went out so far.
 */

/**
 * Asks for URLs, some of them through a cache.
 *
 * @typedef {object} Transport
 * @property {(url: string) => Promise<Answer>} get Ask for a URL, uncached.
 * @property {(key: string, url: string) => Promise<Answer>} cached Ask through the cache under a key.
 * @property {() => number} requests How many requests went out so far.
 */

/**
 * The global `fetch`, or a fake of it.
 *
 * @callback FetchFunction
 * @param {string} url What to fetch.
 * @param {{ headers: Record<string, string> }} init Request headers.
 * @returns {Promise<Response>} The response.
 */

/**
 * Waits.
 *
 * @callback SleepFunction
 * @param {number} ms How long, in milliseconds.
 * @returns {Promise<void>} Settles after the wait.
 */

/**
 * What the network transport needs.
 *
 * @typedef {object} NetworkDeps
 * @property {FetchFunction} fetch Sends a request.
 * @property {SleepFunction} sleep Waits before the retry.
 * @property {() => number} now The time, in milliseconds since 1970.
 */

/** The User-Agent of every request (SPEC K7). */
export const USER_AGENT = 'verwalter-bierfaust (+https://github.com/l5yth/verwalter-bierfaust)';

/** Wait before the retry when the answer names none, in milliseconds. */
export const RETRY_DELAY_MS = 5000;

/** How long a cached tooltip or icon stays fresh, in milliseconds: 30 days. */
export const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** An empty body. */
const EMPTY = Buffer.alloc(0);

/**
 * How URLs map to files in a fixture folder (SPEC K17).
 *
 * @type {Array<[RegExp, (match: RegExpExecArray) => string]>}
 */
const FIXTURE_ROUTES = [
  [
    /^https:\/\/umbralmarket\.com\/api\/forever\/v1\/houses\?region=([a-z]+)$/,
    (m) => `umbral/houses-${m[1]}.json`,
  ],
  [
    /^https:\/\/umbralmarket\.com\/api\/forever\/v1\/items\?region=([a-z]+)&set=([A-Za-z]+)&faction=([a-z]+)$/,
    (m) => `umbral/items-${m[1]}-${m[2]}-${m[3]}.json`,
  ],
  [
    /^https:\/\/umbralmarket\.com\/api\/forever\/v1\/item\/(\d+)\/tooltip\?loc=([a-z]+)$/,
    (m) => `umbral/tooltip-${m[1]}-${m[2]}.json`,
  ],
  [
    /^https:\/\/render\.worldofwarcraft\.com\/[a-z]+\/icons\/56\/([A-Za-z0-9_-]+)\.jpg$/,
    (m) => `icons/${m[1]}.jpg`,
  ],
];

/**
 * The fixture file that answers a URL.
 *
 * @param {string} url The URL.
 * @returns {string | null} Path inside the fixture folder, or `null` for none.
 */
export function fixtureFile(url) {
  for (const [pattern, toFile] of FIXTURE_ROUTES) {
    const match = pattern.exec(url);
    if (match !== null) {
      return toFile(match);
    }
  }
  return null;
}

/**
 * A transport that answers from a fixture folder: a missing file answers 404.
 * It never calls `fetch` and caches nothing (ACCEPTANCE C9j).
 *
 * @param {string} dir The fixture folder.
 * @returns {Transport} The transport.
 */
export function fixtureTransport(dir) {
  let count = 0;
  /**
   * @param {string} url What to read.
   * @returns {Promise<Answer>} The file, or a 404.
   */
  const get = async (url) => {
    count += 1;
    const file = fixtureFile(url);
    if (file === null) {
      return { status: 404, body: EMPTY };
    }
    try {
      return { status: 200, body: await readFile(join(dir, file)) };
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
        return { status: 404, body: EMPTY };
      }
      throw error;
    }
  };
  return { get, cached: (_key, url) => get(url), requests: () => count };
}

/**
 * How long to wait before the retry.
 *
 * @param {string | null} header The `Retry-After` header: seconds or an HTTP date.
 * @param {number} nowMs The time, in milliseconds since 1970.
 * @returns {number} Milliseconds to wait.
 */
export function retryDelay(header, nowMs) {
  if (header === null) {
    return RETRY_DELAY_MS;
  }
  const value = header.trim();
  if (/^\d+$/.test(value)) {
    return Number(value) * 1000;
  }
  const at = Date.parse(value);
  return Number.isNaN(at) ? RETRY_DELAY_MS : Math.max(0, at - nowMs);
}

/**
 * Nothing; settles the request queue whatever the request did.
 *
 * @returns {void}
 */
function settle() {}

/**
 * A fetcher over the network: every request carries the User-Agent, waits for
 * the one before it, and is retried once after a network error, a 429 or a
 * 5xx (ACCEPTANCE C9a to C9c).
 *
 * @param {NetworkDeps} deps Fetch, sleep and clock.
 * @returns {Fetcher} The fetcher.
 */
export function networkFetcher({ fetch, sleep, now }) {
  let count = 0;
  /** @type {Promise<void>} */
  let queue = Promise.resolve();

  /**
   * Send one request.
   *
   * @param {string} url What to fetch.
   * @returns {Promise<Answer & { retryAfter: string | null }>} The answer.
   */
  const attempt = async (url) => {
    count += 1;
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    return {
      status: response.status,
      body: Buffer.from(await response.arrayBuffer()),
      retryAfter: response.headers.get('retry-after'),
    };
  };

  /**
   * The retry: a network error now fails the build.
   *
   * @param {string} url What to fetch.
   * @returns {Promise<Answer>} The answer, whatever its status.
   */
  const retry = async (url) => {
    try {
      const { status, body } = await attempt(url);
      return { status, body };
    } catch (error) {
      throw new BuildError(`GET ${url} failed: ${messageOf(error)}`);
    }
  };

  /**
   * One request with its retry.
   *
   * @param {string} url What to fetch.
   * @returns {Promise<Answer>} The answer.
   */
  const once = async (url) => {
    let first;
    try {
      first = await attempt(url);
    } catch {
      await sleep(RETRY_DELAY_MS);
      return retry(url);
    }
    if (first.status === 429 || first.status >= 500) {
      await sleep(retryDelay(first.retryAfter, now()));
      return retry(url);
    }
    return { status: first.status, body: first.body };
  };

  /**
   * Queue a request behind the ones before it.
   *
   * @param {string} url What to fetch.
   * @returns {Promise<Answer>} The answer.
   */
  const get = (url) => {
    const next = queue.then(() => once(url));
    queue = next.then(settle, settle);
    return next;
  };
  return { get, requests: () => count };
}

/**
 * Read a cache entry.
 *
 * @param {string} dir The cache folder.
 * @param {string} key The entry.
 * @param {number} nowMs The time, in milliseconds since 1970.
 * @returns {Promise<Answer | null>} The cached answer, or `null` when missing,
 *   unreadable, or 30 days old or older.
 */
export async function readCacheEntry(dir, key, nowMs) {
  try {
    const meta = JSON.parse(await readFile(join(dir, `${key}.json`), 'utf8'));
    if (typeof meta?.t !== 'number' || nowMs - meta.t >= CACHE_MAX_AGE_MS) {
      return null;
    }
    if (meta.status === 404) {
      return { status: 404, body: EMPTY };
    }
    if (meta.status !== 200) {
      return null;
    }
    return { status: 200, body: await readFile(join(dir, `${key}.body`)) };
  } catch {
    return null;
  }
}

/**
 * Write a cache entry: the body, then its time and status.
 *
 * @param {string} dir The cache folder.
 * @param {string} key The entry.
 * @param {Answer} answer A 200 or 404 answer.
 * @param {number} nowMs The time, in milliseconds since 1970.
 * @returns {Promise<void>} Settles when written.
 */
export async function writeCacheEntry(dir, key, answer, nowMs) {
  await mkdir(dir, { recursive: true });
  if (answer.status === 200) {
    await writeFile(join(dir, `${key}.body`), answer.body);
  }
  await writeFile(
    join(dir, `${key}.json`),
    `${JSON.stringify({ t: nowMs, status: answer.status })}\n`,
  );
}

/**
 * A transport that keeps 200 and 404 answers of cached requests for 30 days
 * (ACCEPTANCE C9d, C9e).
 *
 * @param {Fetcher} fetcher What asks the network.
 * @param {{ dir: string, now: () => number }} cache The cache folder and clock.
 * @returns {Transport} The transport.
 */
export function cachedTransport(fetcher, { dir, now }) {
  /**
   * @param {string} key The cache entry.
   * @param {string} url What to fetch on a miss.
   * @returns {Promise<Answer>} The answer.
   */
  const cached = async (key, url) => {
    const hit = await readCacheEntry(dir, key, now());
    if (hit !== null) {
      return hit;
    }
    const answer = await fetcher.get(url);
    if (answer.status === 200 || answer.status === 404) {
      await writeCacheEntry(dir, key, answer, now());
    }
    return answer;
  };
  return { get: fetcher.get, cached, requests: fetcher.requests };
}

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
 * The output folder (SPEC K17): `src/` copied unchanged, `data/stock.json`
 * and `icons/`, written into a temporary sibling and renamed into place, so a
 * failed build leaves the old folder as it was. A folder that is not empty
 * and holds no earlier build is never replaced.
 *
 * @module build/site
 */

import { cp, mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { BuildError } from './errors.mjs';

/**
 * What goes into the site besides `src/`.
 *
 * @typedef {object} SiteContent
 * @property {string} src Folder copied unchanged.
 * @property {string} stockJson Text of `data/stock.json`.
 * @property {Map<string, Buffer>} icons Icon bytes by icon name.
 */

/**
 * Whether a path exists.
 *
 * @param {string} path The path.
 * @returns {Promise<boolean>} `true` when it exists.
 */
async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Refuse an output folder the build did not make.
 *
 * @param {string} out The output folder.
 * @returns {Promise<void>} Settles when the folder is missing, empty, or an earlier build.
 * @throws {BuildError} When it is a file, or a folder with content and no `data/stock.json`.
 */
export async function assertReplaceable(out) {
  if (!(await exists(out))) {
    return;
  }
  const info = await stat(out);
  if (info.isDirectory()) {
    const entries = await readdir(out);
    if (entries.length === 0 || (await exists(join(out, 'data', 'stock.json')))) {
      return;
    }
  }
  throw new BuildError(`${out} is not a build output`);
}

/**
 * Write the site and put it in place of the output folder.
 *
 * @param {string} out The output folder.
 * @param {SiteContent} content What goes in.
 * @returns {Promise<void>} Settles when the site is in place.
 */
export async function writeSite(out, { src, stockJson, icons }) {
  const target = resolve(out);
  const tag = `${process.pid}-${Date.now()}`;
  const temp = join(dirname(target), `.${basename(target)}.tmp-${tag}`);
  const old = join(dirname(target), `.${basename(target)}.old-${tag}`);
  try {
    await cp(src, temp, { recursive: true });
    await mkdir(join(temp, 'data'), { recursive: true });
    await writeFile(join(temp, 'data', 'stock.json'), stockJson);
    await mkdir(join(temp, 'icons'), { recursive: true });
    for (const [name, bytes] of icons) {
      await writeFile(join(temp, 'icons', `${name}.jpg`), bytes);
    }
    const replacing = await exists(target);
    if (replacing) {
      await rename(target, old);
    }
    await rename(temp, target);
    if (replacing) {
      await rm(old, { recursive: true, force: true });
    }
  } catch (error) {
    await rm(temp, { recursive: true, force: true });
    throw error;
  }
}

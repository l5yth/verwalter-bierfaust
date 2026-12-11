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
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { BuildError } from '../../../scripts/lib/errors.mjs';
import { assertReplaceable, writeSite } from '../../../scripts/lib/site.mjs';
import { tempDir } from './helpers.js';

describe('output folder', () => {
  /** @type {string} */
  let dir;
  /** @type {string} */
  let src;

  before(async () => {
    dir = await tempDir();
    src = join(dir, 'src');
    await mkdir(join(src, 'js'), { recursive: true });
    await writeFile(join(src, 'index.html'), '<!doctype html>');
    await writeFile(join(src, 'js', 'main.js'), '// main');
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test('a missing, an empty or an earlier build folder may be replaced', async () => {
    await assertReplaceable(join(dir, 'missing'));
    await mkdir(join(dir, 'empty'));
    await assertReplaceable(join(dir, 'empty'));
    await mkdir(join(dir, 'earlier', 'data'), { recursive: true });
    await writeFile(join(dir, 'earlier', 'data', 'stock.json'), '{}');
    await assertReplaceable(join(dir, 'earlier'));
  });

  test('a folder with other content, or a file, is not a build output', async () => {
    await mkdir(join(dir, 'mine'));
    await writeFile(join(dir, 'mine', 'keep.txt'), 'keep');
    await assert.rejects(
      assertReplaceable(join(dir, 'mine')),
      new BuildError(`${join(dir, 'mine')} is not a build output`),
    );
    await writeFile(join(dir, 'file'), 'x');
    await assert.rejects(
      assertReplaceable(join(dir, 'file')),
      new BuildError(`${join(dir, 'file')} is not a build output`),
    );
  });

  test('the site holds src, data/stock.json and icons, and replaces an earlier build', async () => {
    const out = join(dir, 'site');
    await mkdir(join(out, 'data'), { recursive: true });
    await writeFile(join(out, 'data', 'stock.json'), '{}');
    await writeFile(join(out, 'stale.txt'), 'old');
    await writeSite(out, {
      src,
      stockJson: '{"format":1}\n',
      icons: new Map([['inv_x', Buffer.from([0xff, 0xd8])]]),
    });
    assert.deepEqual((await readdir(out)).sort(), ['data', 'icons', 'index.html', 'js']);
    assert.equal(await readFile(join(out, 'data', 'stock.json'), 'utf8'), '{"format":1}\n');
    assert.deepEqual([...(await readFile(join(out, 'icons', 'inv_x.jpg')))], [0xff, 0xd8]);
    assert.equal(await readFile(join(out, 'js', 'main.js'), 'utf8'), '// main');
    assert.deepEqual(
      (await readdir(dir)).filter((name) => name.startsWith('.')),
      [],
    );
  });

  test('a failed write leaves no folder behind', async () => {
    const out = join(dir, 'failed');
    await assert.rejects(
      writeSite(out, { src: join(dir, 'nosrc'), stockJson: '{}', icons: new Map() }),
      { code: 'ENOENT' },
    );
    const left = (await readdir(dir)).filter((name) => name.includes('failed'));
    assert.deepEqual(left, []);
  });
});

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
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { parseBuildArgs, USAGE } from '../../../scripts/lib/args.mjs';
import { BuildError, messageOf, UsageError } from '../../../scripts/lib/errors.mjs';
import {
  countFree,
  freeMatches,
  readConfig,
  readInventory,
  readJsonFile,
  SLOT_PLACES,
  stacksMatch,
} from '../../../scripts/lib/input.mjs';
import { CONFIG, FIXTURE_INVENTORY, readJson, SLOTS_INVENTORY, tempDir } from './helpers.js';

const BANK = {
  banker: 'Verwalter Bierfaust',
  realm: 'RP',
  region: 'eu',
  ruleset: 'rp',
  city: 'Orgrimmar',
};

describe('arguments', () => {
  test('defaults are the repository files, the network, _site and .cache', () => {
    assert.deepEqual(parseBuildArgs([]), {
      inventory: 'data/inventory.json',
      config: 'bank.json',
      fixtures: null,
      out: '_site',
      cache: '.cache',
    });
  });

  test('every option is read', () => {
    const argv = [
      '--inventory',
      'i',
      '--config',
      'c',
      '--fixtures',
      'f',
      '--out',
      'o',
      '--cache',
      'k',
    ];
    assert.deepEqual(parseBuildArgs(argv), {
      inventory: 'i',
      config: 'c',
      fixtures: 'f',
      out: 'o',
      cache: 'k',
    });
  });

  test('an unknown option, a missing value or a positional argument is a usage error', () => {
    for (const argv of [['--nope'], ['--out'], ['extra']]) {
      assert.throws(
        () => parseBuildArgs(argv),
        (error) => error instanceof UsageError && error.message.endsWith(USAGE),
      );
    }
  });
});

describe('errors', () => {
  test('carry their names and messages', () => {
    assert.equal(new BuildError('x').name, 'BuildError');
    assert.equal(new UsageError('y').name, 'UsageError');
    assert.equal(messageOf(new Error('z')), 'z');
    assert.equal(messageOf('plain'), 'plain');
  });
});

describe('input files', () => {
  /** @type {string} */
  let dir;
  /** @type {any} */
  let snapshot;

  before(async () => {
    dir = await tempDir();
    snapshot = await readJson(FIXTURE_INVENTORY);
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /**
   * Write a variant of the fixture snapshot.
   *
   * @param {string} name File name.
   * @param {(json: any) => any} change Changes a copy.
   * @returns {Promise<string>} The path.
   */
  async function variant(name, change) {
    const path = join(dir, name);
    await writeFile(path, JSON.stringify(change(structuredClone(snapshot))));
    return path;
  }

  test('C3 a file that is not JSON is refused', async () => {
    const path = join(dir, 'notjson.json');
    await writeFile(path, '{');
    await assert.rejects(readInventory(path, BANK), new BuildError(`${path} is not JSON`));
  });

  test('C3 a format other than 1 is refused', async () => {
    const path = await variant('format2.json', (j) => ({ ...j, format: 2 }));
    await assert.rejects(readInventory(path, BANK), new BuildError(`${path}: format 2 is not 1`));
  });

  test('C3 a snapshot without the banker is refused', async () => {
    const path = await variant('nobanker.json', (j) => {
      j.characters[0].name = 'Someone Else';
      return j;
    });
    await assert.rejects(
      readInventory(path, BANK),
      new BuildError(`${path}: no character Verwalter Bierfaust-RP`),
    );
  });

  test('C3 a snapshot with any other character is refused', async () => {
    const path = await variant('other.json', (j) => {
      j.characters.push({ ...j.characters[0], name: 'Hilda Kupferkessel' });
      return j;
    });
    await assert.rejects(
      readInventory(path, BANK),
      new BuildError(`${path}: other characters present: Hilda Kupferkessel-RP`),
    );
  });

  test('a snapshot without a character list has no banker', async () => {
    const path = await variant('nolist.json', () => ({ format: 1 }));
    await assert.rejects(
      readInventory(path, BANK),
      new BuildError(`${path}: no character Verwalter Bierfaust-RP`),
    );
  });

  test('a banker without items or faction is refused', async () => {
    const path = await variant('noitems.json', (j) => {
      delete j.characters[0].items;
      return j;
    });
    await assert.rejects(
      readInventory(path, BANK),
      new BuildError(`${path}: Verwalter Bierfaust-RP has no faction or no items`),
    );
  });

  test('the banker and the snapshot time are read; a missing time is null', async () => {
    const read = await readInventory(FIXTURE_INVENTORY, BANK);
    assert.equal(read.banker.name, 'Verwalter Bierfaust');
    assert.equal(read.snapshot, '2026-12-11T10:31:04Z');
    const path = await variant('notime.json', (j) => {
      delete j.snapshot;
      return j;
    });
    assert.equal((await readInventory(path, BANK)).snapshot, null);
  });

  test('an unreadable file cannot be read', async () => {
    const path = join(dir, 'missing.json');
    await assert.rejects(readJsonFile(path), new BuildError(`${path} cannot be read`));
  });

  test('bank.json is read, and a missing key is named', async () => {
    assert.deepEqual(await readConfig(CONFIG), BANK);
    const path = join(dir, 'bank.json');
    await writeFile(path, JSON.stringify({ ...BANK, ruleset: '' }));
    await assert.rejects(readConfig(path), new BuildError(`${path}: ruleset missing`));
  });

  test('RC1 the free slots of the bags and the bank are counted, not the void', async () => {
    assert.equal((await readInventory(SLOTS_INVENTORY, BANK)).emptySlots, 34);
    assert.equal((await readInventory(FIXTURE_INVENTORY, BANK)).emptySlots, null);
    /** @type {Array<[unknown, number | null]>} */
    const cases = [
      [{ bags: 41, bank: 0, void: null }, 41],
      [{ bags: 0, bank: 0 }, 0],
      [{ bags: null, bank: 5 }, 5],
      [{ bags: null, bank: null, void: 3 }, null],
      [{ void: 3 }, null],
      [{}, null],
    ];
    for (const [free, count] of cases) {
      const path = await variant('free.json', (j) => {
        j.characters[0].free = free;
        return j;
      });
      assert.equal((await readInventory(path, BANK)).emptySlots, count, JSON.stringify(free));
    }
    assert.equal(countFree(null), null);
    assert.deepEqual(SLOT_PLACES, ['bags', 'bank']);
  });

  test('RC2 a null free or null stacks count as absent', async () => {
    const path = await variant('nulls.json', (j) => {
      j.characters[0].free = null;
      j.characters[0].items[0].stacks = null;
      return j;
    });
    assert.equal((await readInventory(path, BANK)).emptySlots, null);
  });

  test('RC3 a free that is not a count per place is refused', async () => {
    for (const [name, value] of [
      ['freeneg.json', { bags: -1, bank: 0 }],
      ['freestr.json', { bags: '41', bank: 0 }],
      ['freefrac.json', { bags: 2.5, bank: 0 }],
      ['freeshape.json', 41],
      ['freelist.json', [41, 0]],
    ]) {
      const path = await variant(name, (j) => {
        j.characters[0].free = value;
        return j;
      });
      await assert.rejects(
        readInventory(path, BANK),
        new BuildError(`${path}: free is not a count per place`),
      );
    }
    assert.equal(freeMatches({ bags: 41, bank: 0, void: null }), true);
    assert.equal(freeMatches(null), false);
  });

  test('RC3 stacks that do not split where are refused', async () => {
    /** @type {Array<[string, number, any]>} */
    const cases = [
      ['stacksum.json', 2770, { bank: [20, 20] }],
      ['stackmissing.json', 2589, { mail: [15] }],
      ['stackzero.json', 2770, { bank: [51, 0] }],
      ['stackshape.json', 2770, [51]],
      ['stackextra.json', 2770, { bank: [51], mail: [1] }],
      ['stackempty.json', 2770, { bank: [] }],
      ['stacktext.json', 2770, { bank: '51' }],
      ['stackfrac.json', 2770, { bank: [50.5, 0.5] }],
    ];
    for (const [name, id, stacks] of cases) {
      const path = await variant(name, (j) => {
        j.characters[0].items.find((/** @type {any} */ x) => x.id === id).stacks = stacks;
        return j;
      });
      await assert.rejects(
        readInventory(path, BANK),
        new BuildError(`${path}: item ${id}: stacks do not match where`),
      );
    }
  });

  test('RC3 stacks match where; equipped may be left out', () => {
    assert.equal(stacksMatch({ bank: [20, 20, 11] }, { bank: 51 }), true);
    assert.equal(stacksMatch({ bank: [1] }, { bank: 1, equipped: 1 }), true);
    assert.equal(stacksMatch({ bank: [1], equipped: [1] }, { bank: 1, equipped: 1 }), true);
    assert.equal(stacksMatch({ bank: [1], equipped: [2] }, { bank: 1, equipped: 1 }), false);
    assert.equal(stacksMatch(null, { bank: 1 }), false);
    assert.equal(stacksMatch({ bank: [1] }, undefined), false);
    assert.equal(stacksMatch({}, undefined), true);
  });
});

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
 * Unit tests of the API-doc gate (ACCEPTANCE A4).
 *
 * @module test/docs-check
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  findMissingModules,
  findUndocumented,
  runDocsCheck,
} from '../../scripts/lib/docs-check.mjs';

/** Root of the repository. */
const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
/** @type {string[]} */
const made = [];

after(() => Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true }))));

/**
 * A fake process runner that hands out canned results in order.
 *
 * @param {object[]} results Results to return, one per call.
 * @returns {{ spawn: any, calls: { command: string, args: string[] }[] }} The runner and its call log.
 */
function fakeSpawn(results) {
  /** @type {{ command: string, args: string[] }[]} */
  const calls = [];
  const spawn = (/** @type {string} */ command, /** @type {string[]} */ args) => {
    calls.push({ command, args });
    return results.shift();
  };
  return { spawn, calls };
}

/**
 * Collects logged lines.
 *
 * @returns {{ lines: string[], log: (line: string) => void }} The lines and the sink.
 */
function collect() {
  /** @type {string[]} */
  const lines = [];
  return { lines, log: (line) => lines.push(line) };
}

describe('docs check', () => {
  it('A4 a loop binding at module level is not API, a constant beside it is', () => {
    const at = (/** @type {number} */ lineno) => ({ path: '/src', filename: 'sheet.js', lineno });
    const found = findUndocumented([
      {
        kind: 'constant',
        scope: 'global',
        longname: 'punk',
        undocumented: true,
        meta: { ...at(3), code: { name: 'punk' } },
      },
      {
        kind: 'constant',
        scope: 'global',
        longname: 'width',
        undocumented: true,
        meta: { ...at(4), code: { name: 'width', type: 'CallExpression' } },
      },
    ]);
    assert.deepEqual(found, ['sheet.js:4 constant width']);
  });

  it('A4 findUndocumented lists undocumented API symbols and ignores twins and noise', () => {
    const at = (/** @type {string} */ filename, /** @type {number} */ lineno) => ({
      path: '/repo/src',
      filename,
      lineno,
    });
    const doclets = [
      { kind: 'function', longname: 'a', scope: 'global', meta: at('x.js', 3) },
      { kind: 'function', longname: 'a', scope: 'global', undocumented: true, meta: at('x.js', 3) },
      { kind: 'function', longname: 'b', scope: 'global', undocumented: true, meta: at('x.js', 9) },
      { kind: 'member', longname: 'c~d', scope: 'inner', undocumented: true, meta: at('x.js', 5) },
      {
        kind: 'function',
        longname: 'module:i18n~EN.title',
        scope: 'static',
        undocumented: true,
        meta: at('x.js', 8),
      },
      {
        kind: 'function',
        longname: '<anonymous>~cb',
        scope: 'static',
        undocumented: true,
        meta: at('x.js', 6),
      },
      {
        kind: 'member',
        longname: 'T.key',
        scope: 'static',
        undocumented: true,
        meta: at('x.js', 7),
      },
      { kind: 'package', longname: 'package:undefined', undocumented: true },
      { kind: 'class', longname: 'K', scope: 'global', meta: at('x.js', 20) },
      {
        kind: 'class',
        longname: 'K#K',
        memberof: 'K',
        scope: 'instance',
        undocumented: true,
        meta: at('x.js', 22),
      },
      {
        kind: 'member',
        longname: 'K#field',
        memberof: 'K',
        scope: 'instance',
        undocumented: true,
        meta: at('x.js', 23),
      },
      {
        kind: 'member',
        longname: 'K#ring[undefined]',
        memberof: 'K',
        scope: 'instance',
        undocumented: true,
        meta: at('x.js', 24),
      },
      { kind: 'class', longname: 'E', scope: 'global', undocumented: true },
      { kind: 'class', longname: 'E#E', scope: 'instance', undocumented: true },
      { kind: 'function', longname: 'a', scope: 'global', undocumented: true, meta: at('y.js', 1) },
    ];
    assert.deepEqual(findUndocumented(doclets), [
      'x.js:9 function b',
      'x.js:23 member K#field',
      '?:0 class E',
      '?:0 class E#E',
      'y.js:1 function a',
    ]);
  });

  it('A4 findMissingModules names every file without a module doclet', () => {
    const doclets = [
      { kind: 'module', longname: 'module:a', meta: { path: '/repo/src/js', filename: 'a.js' } },
      {
        kind: 'function',
        longname: 'module:a.f',
        meta: { path: '/repo/src/js', filename: 'a.js' },
      },
      { kind: 'function', longname: 'f', meta: { path: '/repo/src/js', filename: 'nomodule.js' } },
      { kind: 'constant', longname: 'k', meta: { path: '/repo/scripts', filename: 'b.mjs' } },
      { kind: 'package', longname: 'package:undefined' },
      { kind: 'function', longname: 'g', meta: { filename: 'pathless.js' } },
    ];
    assert.deepEqual(findMissingModules(doclets, '/repo'), [
      'scripts/b.mjs no @module tag',
      'src/js/nomodule.js no @module tag',
    ]);
  });

  it('A4 runDocsCheck passes when every file has a module and nothing is undocumented', () => {
    const doclets = [
      { kind: 'module', longname: 'module:a', meta: { path: '/r/src', filename: 'a.js' } },
    ];
    const { spawn, calls } = fakeSpawn([
      { status: 0, stdout: JSON.stringify(doclets), stderr: '' },
      { status: 0, stdout: '', stderr: '' },
    ]);
    const { lines, log } = collect();
    assert.equal(runDocsCheck({ toolsDir: 'tools', spawn, log, root: '/r' }), 0);
    assert.deepEqual(lines, ['undocumented: 0']);
    assert.deepEqual(calls[0], { command: 'tools/jsdoc', args: ['-c', 'jsdoc.json', '-X'] });
    assert.deepEqual(calls[1], { command: 'tools/tsc', args: ['--noEmit', '-p', 'jsconfig.json'] });
  });

  it('A4 runDocsCheck fails and names a file without an @module tag', () => {
    const doclets = [
      { kind: 'function', longname: 'f', meta: { path: '/r/src/js', filename: 'nomodule.js' } },
    ];
    const { spawn } = fakeSpawn([
      { status: 0, stdout: JSON.stringify(doclets), stderr: '' },
      { status: 0, stdout: '', stderr: '' },
    ]);
    const { lines, log } = collect();
    assert.equal(runDocsCheck({ toolsDir: 'tools', spawn, log, root: '/r' }), 1);
    assert.deepEqual(lines, ['missing docs: src/js/nomodule.js no @module tag', 'undocumented: 1']);
  });

  it('A4 runDocsCheck fails and names every undocumented symbol once', () => {
    const bare = {
      kind: 'function',
      longname: 'module:probe2.bare',
      undocumented: true,
      scope: 'static',
      meta: { path: '/r', filename: 'probe2.js', lineno: 3 },
    };
    const doclets = [
      { kind: 'module', longname: 'module:probe2', meta: { path: '/r', filename: 'probe2.js' } },
      bare,
      { ...bare },
    ];
    const { spawn } = fakeSpawn([
      { status: 0, stdout: JSON.stringify(doclets), stderr: '' },
      { status: 0, stdout: '', stderr: '' },
    ]);
    const { lines, log } = collect();
    assert.equal(runDocsCheck({ toolsDir: 'tools', spawn, log, root: '/r' }), 1);
    assert.deepEqual(lines, [
      'missing docs: probe2.js:3 function module:probe2.bare',
      'undocumented: 1',
    ]);
  });

  it('A4 runDocsCheck fails when jsdoc fails, without running tsc', () => {
    const { spawn, calls } = fakeSpawn([{ status: 1, stdout: '', stderr: 'boom' }]);
    const { lines, log } = collect();
    assert.equal(runDocsCheck({ toolsDir: 'tools', spawn, log }), 1);
    assert.equal(calls.length, 1);
    assert.match(lines[0], /jsdoc failed:\nboom/);
  });

  it('A4 runDocsCheck fails when the types do not check', () => {
    const { spawn } = fakeSpawn([
      { status: 0, stdout: '[]', stderr: '' },
      { status: 2, stdout: 'error TS7006', stderr: 'more' },
    ]);
    const { lines, log } = collect();
    assert.equal(runDocsCheck({ toolsDir: 'tools', spawn, log }), 1);
    assert.equal(lines[0], 'undocumented: 0');
    assert.match(lines[1], /tsc failed:\nerror TS7006more/);
  });

  it('A4 the docs:check entry runs the tools from DOCS_TOOLS_DIR and reports', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'bierfaust-tools-'));
    made.push(dir);
    await writeFile(join(dir, 'jsdoc'), '#!/bin/sh\necho "[]"\n', { mode: 0o755 });
    await writeFile(join(dir, 'tsc'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const result = spawnSync(process.execPath, [join(REPO, 'scripts/docs-check.mjs')], {
      cwd: REPO,
      env: { ...process.env, DOCS_TOOLS_DIR: dir },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /^undocumented: 0$/m);
  });
});

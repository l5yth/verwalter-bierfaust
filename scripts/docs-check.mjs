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
 * `npm run docs:check`: fail on missing `@module` tags, undocumented API and
 * type errors. `DOCS_TOOLS_DIR` points at another tools directory; the tests
 * use it.
 *
 * @module docs-check
 */

import { runDocsCheck } from './lib/docs-check.mjs';

process.exitCode = runDocsCheck({
  toolsDir: process.env.DOCS_TOOLS_DIR ?? 'node_modules/.bin',
});

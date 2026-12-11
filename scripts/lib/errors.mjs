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
 * Errors the build reports. The command line prints each as one line,
 * `build: <message>`, and exits 1 for a {@link BuildError} and 2 for a
 * {@link UsageError} (SPEC K17).
 *
 * @module build/errors
 */

/** A refusal (SPEC K2) or a failure (SPEC K7): exit 1. */
export class BuildError extends Error {
  /**
   * @param {string} message What went wrong, without the `build: ` prefix.
   */
  constructor(message) {
    super(message);
    /** The class name, shown when the error is printed. */
    this.name = 'BuildError';
  }
}

/** Wrong command-line arguments: exit 2. */
export class UsageError extends Error {
  /**
   * @param {string} message What is wrong with the arguments, without the `build: ` prefix.
   */
  constructor(message) {
    super(message);
    /** The class name, shown when the error is printed. */
    this.name = 'UsageError';
  }
}

/**
 * The message of anything thrown.
 *
 * @param {unknown} error What was thrown.
 * @returns {string} Its message, or its text when it is no `Error`.
 */
export function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

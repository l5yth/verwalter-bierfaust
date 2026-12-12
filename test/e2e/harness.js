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
 * Zero-dependency Chromium driver for the end-to-end tests: finds the
 * browser on `PATH`, builds the test sites from the
 * fixture, serves them, and speaks the DevTools protocol over the global
 * WebSocket.
 *
 * @module test/e2e/harness
 */

import { spawn, spawnSync } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

/** Root of the repository. */
export const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));

/** The line a run without a browser fails or skips with. */
export const NO_BROWSER = 'test:e2e: no Chromium or Google Chrome on PATH';

/** Browser executables looked for on `PATH`, in order of preference. */
export const BROWSERS = ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'];

/** Path the site is served under, as on GitHub Pages. */
export const BASE = '/verwalter-bierfaust/';

/**
 * A served site.
 *
 * @typedef {object} Site
 * @property {string} origin Scheme, host and port, such as `http://127.0.0.1:41234`.
 * @property {string} url The page's address, the origin followed by {@link BASE}.
 * @property {() => Promise<void>} close Stops the server.
 */

/**
 * How to open a page.
 *
 * @typedef {object} PageOptions
 * @property {string} url Address to load.
 * @property {number} [width] Viewport width in CSS pixels; 1440 by default.
 * @property {number} [height] Viewport height in CSS pixels; 900 by default.
 * @property {string} [lang] Browser language, such as `de-DE`; `en-US` by default.
 * @property {boolean} [mobile] Emulate a phone: viewport meta and touch.
 * @property {boolean} [touch] Emulate a touch screen without a phone's viewport.
 */

/**
 * A DevTools protocol message without an id: an event.
 *
 * @typedef {object} CdpEvent
 * @property {string} method Event name.
 * @property {any} params Event parameters.
 * @property {string} [sessionId] Session the event belongs to.
 */

/**
 * Find a Chromium or Google Chrome executable on a search path.
 *
 * @param {string} pathEnv The value of `PATH`.
 * @returns {string | null} Absolute path of the first executable found, or `null`.
 */
export function findBrowser(pathEnv) {
  for (const name of BROWSERS) {
    for (const dir of pathEnv.split(delimiter)) {
      if (dir === '') {
        continue;
      }
      const file = join(dir, name);
      try {
        accessSync(file, constants.X_OK);
        if (statSync(file).isFile()) {
          return file;
        }
      } catch {
        // Not here; try the next folder.
      }
    }
  }
  return null;
}

/**
 * Make a fresh folder under the system's temporary folder.
 *
 * @param {string} prefix Start of the folder name.
 * @returns {Promise<string>} Its path.
 */
export function makeTemp(prefix) {
  return mkdtemp(join(tmpdir(), prefix));
}

/**
 * Build a site from recorded answers and icons.
 *
 * @param {string} inventory Path of the lagerbuch snapshot.
 * @param {string} out Output folder; must not exist yet.
 * @param {string} [fixtures] Folder of the recorded answers; the acceptance
 *   fixture when left out.
 * @returns {void}
 */
export function buildSite(inventory, out, fixtures = 'test/fixtures/acceptance') {
  const result = spawnSync(
    process.execPath,
    ['scripts/build.mjs', '--fixtures', fixtures, '--inventory', inventory, '--out', out],
    { cwd: REPO, encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(`build of ${inventory} exited ${result.status}: ${result.stderr}`);
  }
}

/**
 * Serve a built site on 127.0.0.1 with a free port, through the repository's
 * own server (`scripts/serve.mjs`).
 *
 * @param {string} root The built site.
 * @returns {Promise<Site>} The running site.
 */
export async function serveSite(root) {
  const { createSiteServer } = await import('../../scripts/serve.mjs');
  /** @type {import('node:http').Server} */
  const server = createSiteServer(root);
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => ok(undefined));
  });
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  const origin = `http://127.0.0.1:${port}`;
  return {
    origin,
    url: `${origin}${BASE}`,
    close: () =>
      new Promise((ok) => {
        server.closeAllConnections();
        server.close(() => ok(undefined));
      }),
  };
}

/**
 * A DevTools protocol connection over the global WebSocket.
 */
export class Cdp {
  /**
   * Wrap an open socket.
   *
   * @param {WebSocket} socket An open socket to the browser.
   */
  constructor(socket) {
    /** The socket. */
    this.socket = socket;
    /** Id of the next command. */
    this.nextId = 1;
    /** @type {Map<number, { ok: (value: any) => void, fail: (error: Error) => void, method: string }>} */
    this.pending = new Map();
    /** @type {Set<(event: CdpEvent) => void>} */
    this.listeners = new Set();
    socket.addEventListener('message', (event) => this.receive(String(event.data)));
    socket.addEventListener('close', () => {
      for (const entry of this.pending.values()) {
        entry.fail(new Error(`${entry.method}: DevTools socket closed`));
      }
      this.pending.clear();
    });
  }

  /**
   * Connect to a DevTools WebSocket URL.
   *
   * @param {string} url The browser's `ws://` URL.
   * @returns {Promise<Cdp>} The connection.
   */
  static connect(url) {
    return new Promise((ok, fail) => {
      const socket = new WebSocket(url);
      socket.addEventListener('open', () => ok(new Cdp(socket)), { once: true });
      socket.addEventListener('error', () => fail(new Error(`cannot connect to ${url}`)), {
        once: true,
      });
    });
  }

  /**
   * Route one incoming message to its command or to the event listeners.
   *
   * @param {string} text The raw message.
   * @returns {void}
   */
  receive(text) {
    const message = JSON.parse(text);
    if (message.id === undefined) {
      for (const listener of this.listeners) {
        listener(message);
      }
      return;
    }
    const entry = this.pending.get(message.id);
    if (entry === undefined) {
      return;
    }
    this.pending.delete(message.id);
    if (message.error) {
      entry.fail(new Error(`${entry.method}: ${message.error.message}`));
    } else {
      entry.ok(message.result);
    }
  }

  /**
   * Send a command and wait for its result.
   *
   * @param {string} method Command name, such as `Page.navigate`.
   * @param {object} [params] Command parameters.
   * @param {string} [sessionId] Target session, for page commands.
   * @returns {Promise<any>} The command's result.
   */
  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((ok, fail) => {
      this.pending.set(id, { ok, fail, method });
      this.socket.send(JSON.stringify(payload));
    });
  }

  /**
   * Listen to every event.
   *
   * @param {(event: CdpEvent) => void} listener Called with each event.
   * @returns {() => void} Stops listening.
   */
  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Close the socket.
   *
   * @returns {void}
   */
  close() {
    this.socket.close();
  }
}

/**
 * One tab in its own browser context, so storage never leaks between tests.
 */
export class Page {
  /**
   * Wrap an attached target.
   *
   * @param {Cdp} cdp The browser connection.
   * @param {string} sessionId The flat session of the target.
   * @param {string} browserContextId The target's own browser context.
   */
  constructor(cdp, sessionId, browserContextId) {
    /** The browser connection. */
    this.cdp = cdp;
    /** The flat session of the target. */
    this.sessionId = sessionId;
    /** The target's own browser context. */
    this.browserContextId = browserContextId;
    /** @type {string[]} Every URL the page requested, in order. */
    this.requests = [];
    /** Stops recording requests. */
    this.stopListening = cdp.on((event) => {
      if (event.sessionId === sessionId && event.method === 'Network.requestWillBeSent') {
        this.requests.push(event.params.request.url);
      }
    });
  }

  /**
   * Send a command to this page.
   *
   * @param {string} method Command name.
   * @param {object} [params] Command parameters.
   * @returns {Promise<any>} The command's result.
   */
  send(method, params = {}) {
    return this.cdp.send(method, params, this.sessionId);
  }

  /**
   * Evaluate an expression in the page and return its value.
   *
   * @param {string} expression JavaScript; a promise is awaited.
   * @returns {Promise<any>} The value, passed by value.
   */
  async evaluate(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (exceptionDetails) {
      const reason = exceptionDetails.exception?.description ?? exceptionDetails.text;
      throw new Error(`evaluate failed: ${reason}\n${expression}`);
    }
    return result.value;
  }

  /**
   * Wait until an expression is truthy; errors count as not yet.
   *
   * @param {string} expression JavaScript to poll.
   * @param {number} [timeout] Milliseconds to wait at most.
   * @returns {Promise<void>} Resolves once the expression holds.
   */
  async waitFor(expression, timeout = 10000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        if (await this.evaluate(expression)) {
          return;
        }
      } catch {
        // The document may be between navigations; poll again.
      }
      await delay(50);
    }
    throw new Error(`timed out waiting for ${expression}`);
  }

  /**
   * Wait for the page to finish its first render (`body[data-ready="true"]`).
   *
   * @returns {Promise<void>} Resolves once the page is ready.
   */
  waitForReady() {
    return this.waitFor(
      `document.readyState === 'complete' && document.body?.dataset.ready === 'true'`,
    );
  }

  /**
   * Load an address and wait for the page to be ready.
   *
   * @param {string} url Address to load.
   * @returns {Promise<void>} Resolves once the page is ready.
   */
  async goto(url) {
    await this.send('Page.navigate', { url });
    await this.waitForReady();
  }

  /**
   * Reload the page and wait for the new document to be ready.
   *
   * @returns {Promise<void>} Resolves once the reloaded page is ready.
   */
  async reload() {
    await this.evaluate(`document.body.dataset.ready = 'stale'`);
    await this.send('Page.reload');
    await this.waitForReady();
  }

  /**
   * Wait for the next two animation frames, so rendering has caught up.
   *
   * @returns {Promise<void>} Resolves after the frames.
   */
  async settle() {
    await this.evaluate(
      'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))',
    );
  }

  /**
   * Click the first element that matches a selector.
   *
   * @param {string} selector CSS selector.
   * @returns {Promise<void>} Resolves after the click has rendered.
   */
  async click(selector) {
    const s = JSON.stringify(selector);
    await this.evaluate(
      `(() => { const el = document.querySelector(${s}); if (!el) throw new Error('no element ' + ${s}); el.click(); return true; })()`,
    );
    await this.settle();
  }

  /**
   * Put text into an input the way typing ends: set the value, fire `input`.
   *
   * @param {string} selector CSS selector of the input.
   * @param {string} value Text to enter.
   * @returns {Promise<void>} Resolves after the change has rendered.
   */
  async fill(selector, value) {
    const s = JSON.stringify(selector);
    await this.evaluate(
      `(() => { const el = document.querySelector(${s}); if (!el) throw new Error('no element ' + ${s}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`,
    );
    await this.settle();
  }

  /**
   * Choose an option of a `select` the way the menu does: set its value and
   * fire `change`.
   *
   * @param {string} selector CSS selector of the `select`.
   * @param {string} value Value of the option.
   * @returns {Promise<void>} Resolves after the change has rendered.
   */
  async choose(selector, value) {
    const s = JSON.stringify(selector);
    await this.evaluate(
      `(() => { const el = document.querySelector(${s}); if (!el) throw new Error('no element ' + ${s}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`,
    );
    await this.settle();
  }

  /**
   * The centre of an element on the screen, after scrolling it to the middle
   * of the window.
   *
   * @param {string} selector CSS selector.
   * @param {number} index Which of the matching elements, 0 first.
   * @returns {Promise<{ x: number, y: number }>} The point, in window coordinates.
   */
  centre(selector, index) {
    const s = JSON.stringify(selector);
    return this.evaluate(
      `(() => { const el = document.querySelectorAll(${s})[${index}]; if (!el) throw new Error('no element ' + ${s}); el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`,
    );
  }

  /**
   * Move the mouse onto an element, as a hand on the mouse would.
   *
   * @param {string} selector CSS selector.
   * @param {number} [index] Which of the matching elements, 0 first.
   * @returns {Promise<void>} Resolves after the move has rendered.
   */
  async hover(selector, index = 0) {
    const { x, y } = await this.centre(selector, index);
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.settle();
  }

  /**
   * Move the mouse to the window's top left corner, off every tile.
   *
   * @returns {Promise<void>} Resolves after the move has rendered.
   */
  async mouseAway() {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await this.settle();
  }

  /**
   * Put a finger on an element, or lift it again. The page must emulate
   * touch (`touch` or `mobile` of {@link PageOptions}).
   *
   * @param {string} selector CSS selector.
   * @param {'touchStart' | 'touchEnd'} type Down or up.
   * @returns {Promise<void>} Resolves after the touch has rendered.
   */
  async touch(selector, type) {
    const { x, y } = await this.centre(selector, 0);
    const touchPoints = type === 'touchStart' ? [{ x, y }] : [];
    await this.send('Input.dispatchTouchEvent', { type, touchPoints });
    await this.settle();
  }

  /**
   * Change the viewport, as a resized window would.
   *
   * @param {number} width Width in CSS pixels.
   * @param {number} height Height in CSS pixels.
   * @returns {Promise<void>} Resolves after the page has laid out again.
   */
  async resize(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await this.settle();
  }

  /**
   * Press and release a key through the input pipeline, as a keyboard would.
   *
   * @param {'Tab' | 'Enter' | 'Escape'} key The key.
   * @returns {Promise<void>} Resolves after the key has been handled.
   */
  async press(key) {
    const codes = { Tab: 9, Enter: 13, Escape: 27 };
    const base = { key, code: key, windowsVirtualKeyCode: codes[key] };
    const down = key === 'Enter' ? { type: 'keyDown', text: '\r' } : { type: 'rawKeyDown' };
    await this.send('Input.dispatchKeyEvent', { ...base, ...down });
    await this.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
    await this.settle();
  }

  /**
   * Text of the first element that matches a selector, as the page wrote it:
   * `textContent` with white space collapsed, so CSS `text-transform` does not
   * change it. Visibility is checked apart, with {@link Page#shown}.
   *
   * @param {string} selector CSS selector.
   * @returns {Promise<string | null>} The text, or `null` when absent.
   */
  text(selector) {
    return this.evaluate(
      `document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`,
    );
  }

  /**
   * Rendered text of the first element that matches a selector.
   *
   * @param {string} selector CSS selector.
   * @returns {Promise<string | null>} Its trimmed `innerText`, or `null` when absent.
   */
  visibleText(selector) {
    return this.evaluate(
      `document.querySelector(${JSON.stringify(selector)})?.innerText.trim() ?? null`,
    );
  }

  /**
   * An attribute of the first element that matches a selector.
   *
   * @param {string} selector CSS selector.
   * @param {string} name Attribute name.
   * @returns {Promise<string | null>} Its value, or `null`.
   */
  attr(selector, name) {
    return this.evaluate(
      `document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(name)}) ?? null`,
    );
  }

  /**
   * Whether the first element that matches a selector is rendered and visible.
   *
   * @param {string} selector CSS selector.
   * @returns {Promise<boolean>} `true` when it exists, has a box and is not hidden.
   */
  shown(selector) {
    return this.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'; })()`,
    );
  }

  /**
   * A computed style property of the first element that matches a selector.
   *
   * @param {string} selector CSS selector.
   * @param {string} property Property name in camel case, such as `borderTopColor`.
   * @returns {Promise<string | null>} The computed value, or `null` when absent.
   */
  style(selector, property) {
    return this.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? getComputedStyle(el)[${JSON.stringify(property)}] : null; })()`,
    );
  }

  /**
   * Ids of the bag's tiles, in display order.
   *
   * @returns {Promise<number[]>} The item ids.
   */
  bagIds() {
    return this.evaluate(
      `[...document.querySelectorAll('#bag .item')].map((el) => Number(el.dataset.id))`,
    );
  }

  /**
   * Close the tab and drop its browser context.
   *
   * @returns {Promise<void>} Resolves once the context is gone.
   */
  async close() {
    this.stopListening();
    await this.cdp.send('Target.disposeBrowserContext', {
      browserContextId: this.browserContextId,
    });
  }
}

/**
 * A running headless browser.
 */
export class Browser {
  /**
   * Wrap a launched browser.
   *
   * @param {import('node:child_process').ChildProcess} child The browser process.
   * @param {Cdp} cdp The DevTools connection.
   * @param {string} profile The temporary profile folder.
   * @param {string} userAgent The browser's own user agent.
   */
  constructor(child, cdp, profile, userAgent) {
    /** The browser process. */
    this.child = child;
    /** The DevTools connection. */
    this.cdp = cdp;
    /** The temporary profile folder. */
    this.profile = profile;
    /** The browser's own user agent. */
    this.userAgent = userAgent;
  }

  /**
   * Open a tab in a fresh browser context, emulate the time zone, viewport and
   * language, load the address and wait for the first render.
   *
   * @param {PageOptions} options What to open and how.
   * @returns {Promise<Page>} The ready page.
   */
  async newPage({
    url,
    width = 1440,
    height = 900,
    lang = 'en-US',
    mobile = false,
    touch = false,
  }) {
    const { browserContextId } = await this.cdp.send('Target.createBrowserContext');
    const { targetId } = await this.cdp.send('Target.createTarget', {
      url: 'about:blank',
      browserContextId,
    });
    const { sessionId } = await this.cdp.send('Target.attachToTarget', {
      targetId,
      flatten: true,
    });
    const page = new Page(this.cdp, sessionId, browserContextId);
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Network.enable');
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Berlin' });
    await page.send('Emulation.setLocaleOverride', { locale: lang });
    await page.send('Emulation.setUserAgentOverride', {
      userAgent: this.userAgent,
      acceptLanguage: lang,
    });
    await page.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });
    if (mobile || touch) {
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    }
    await page.goto(url);
    return page;
  }

  /**
   * Close the browser and delete its profile.
   *
   * @returns {Promise<void>} Resolves once the process has exited.
   */
  async close() {
    const exited = new Promise((ok) => {
      if (this.child.exitCode !== null || this.child.signalCode !== null) {
        ok(undefined);
      } else {
        this.child.once('exit', () => ok(undefined));
      }
    });
    try {
      await Promise.race([this.cdp.send('Browser.close'), delay(2000)]);
    } catch {
      // The socket closes as the browser goes; that is the expected end.
    }
    this.cdp.close();
    const killer = setTimeout(() => this.child.kill('SIGKILL'), 5000);
    await exited;
    clearTimeout(killer);
    await rm(this.profile, { recursive: true, force: true });
  }
}

/**
 * How to launch the browser.
 *
 * @typedef {object} BrowserOptions
 * @property {boolean} [scrollbars] Show classic scrollbars, which take their
 *   width from the page as on most desktops; none by default, so that a page
 *   has the whole width a test names.
 */

/**
 * Launch a headless browser with a fresh profile and background networking off,
 * and connect to it.
 *
 * @param {string} executable Path of the browser.
 * @param {BrowserOptions} [options] How to launch it.
 * @returns {Promise<Browser>} The running browser.
 */
export async function launchBrowser(executable, { scrollbars = false } = {}) {
  const profile = await makeTemp('bierfaust-chrome-');
  const args = [
    '--headless',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-default-apps',
    '--disable-domain-reliability',
    '--metrics-recording-only',
    '--disable-gpu',
    ...(scrollbars ? [] : ['--hide-scrollbars']),
    '--mute-audio',
    '--window-size=1440,900',
    ...(process.env.CI ? ['--no-sandbox'] : []),
    'about:blank',
  ];
  const child = spawn(executable, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const stderr = child.stderr;
  if (stderr === null) {
    throw new Error(`${executable} has no standard error`);
  }
  stderr.setEncoding('utf8');
  /** @type {string} */
  const wsUrl = await new Promise((ok, fail) => {
    let text = '';
    const timer = setTimeout(
      () => fail(new Error(`no DevTools URL from ${executable}:\n${text}`)),
      20000,
    );
    stderr.on('data', (chunk) => {
      if (text.length < 65536) {
        text += chunk;
      }
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(text);
      if (match) {
        clearTimeout(timer);
        ok(match[1]);
      }
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      fail(new Error(`${executable} exited with ${code}:\n${text}`));
    });
  });
  const cdp = await Cdp.connect(wsUrl);
  const { userAgent } = await cdp.send('Browser.getVersion');
  return new Browser(child, cdp, profile, userAgent);
}

/**
 * What a site is built from.
 *
 * @typedef {object} SiteSource
 * @property {string} inventory Path of the snapshot, below the repository.
 * @property {string} [fixtures] Folder of the recorded answers; the acceptance
 *   fixture when left out.
 */

/**
 * The sites and the browser of one test file. They start with the first page
 * a test opens, so a run that selects none of the file's tests starts nothing
 * and ends.
 */
export class World {
  /**
   * Name the sites; nothing is built yet.
   *
   * @param {Record<string, SiteSource>} sources What each site is built from, by name.
   * @param {BrowserOptions} [options] How to launch the browser.
   */
  constructor(sources, options = {}) {
    /** What each site is built from, by name. */
    this.sources = sources;
    /** How to launch the browser. */
    this.options = options;
    /** @type {(() => Promise<unknown>)[]} Stops what has started, the first started last. */
    this.stops = [];
    /** @type {Promise<{ browser: Browser, sites: Record<string, Site> }> | undefined} The running world. */
    this.started = undefined;
    /** @type {{ origin: string, url: string }[]} Every request any page made, with its site. */
    this.seen = [];
  }

  /**
   * Build and serve the sites and launch the browser, once.
   *
   * @returns {Promise<{ browser: Browser, sites: Record<string, Site> }>} The running world.
   */
  start() {
    this.started ??= (async () => {
      const temp = await makeTemp('bierfaust-e2e-');
      this.stops.unshift(() => rm(temp, { recursive: true, force: true }));
      /** @type {Record<string, Site>} */
      const sites = {};
      for (const [name, { inventory, fixtures }] of Object.entries(this.sources)) {
        buildSite(inventory, join(temp, name), fixtures);
        const site = await serveSite(join(temp, name));
        this.stops.unshift(() => site.close());
        sites[name] = site;
      }
      const browser = await launchBrowser(
        String(findBrowser(process.env.PATH ?? '')),
        this.options,
      );
      this.stops.unshift(() => browser.close());
      return { browser, sites };
    })();
    return this.started;
  }

  /**
   * Open a site in a fresh tab, run checks on it, and close it again, keeping
   * the requests it made.
   *
   * @param {string} name Name of the site.
   * @param {Omit<PageOptions, 'url'>} options Viewport and language.
   * @param {(page: Page) => Promise<void>} checks The checks.
   * @returns {Promise<void>} Resolves when the checks pass.
   */
  async withPage(name, options, checks) {
    const { browser, sites } = await this.start();
    const site = sites[name];
    const page = await browser.newPage({ url: site.url, ...options });
    try {
      await checks(page);
    } finally {
      this.seen.push(...page.requests.map((url) => ({ origin: site.origin, url })));
      await page.close();
    }
  }

  /**
   * Stop the browser and the sites and delete what was built: whatever has
   * started, so a browser that fails to start leaves no server behind that
   * would keep the test run from ending.
   *
   * @returns {Promise<void>} Resolves once everything has stopped.
   */
  async close() {
    for (const stop of this.stops.splice(0)) {
      await stop();
    }
  }
}

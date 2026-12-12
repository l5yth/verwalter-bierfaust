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
 * @file Hand-written DOM fakes for the page's unit tests: just enough of
 * `Document`, `Element` and `Window` for `src/js` to run under Node, plus
 * search helpers for the assertions.
 */

import { readFileSync } from 'node:fs';

/** The 12-item stock a build of the acceptance fixture writes. */
export const STOCK_TEXT = readFileSync(new URL('./stock.json', import.meta.url), 'utf8');

/**
 * A fresh copy of the acceptance stock.
 *
 * @returns {any} The stock.
 */
export function fixtureStock() {
  return JSON.parse(STOCK_TEXT);
}

/**
 * An event as listeners see it: its type and target, and the calls that
 * cancel its default or stop it from bubbling, which it records.
 *
 * @param {string} type Event type.
 * @param {unknown} target The element it happened to.
 * @param {object} init Extra fields, such as `key`.
 * @returns {any} The event.
 */
export function fakeEvent(type, target, init) {
  return {
    type,
    target,
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
    ...init,
  };
}

/** One element of the fake tree; text children are plain strings. */
export class FakeElement {
  /**
   * @param {FakeDocument} doc Owner document.
   * @param {string} tag Tag name.
   * @param {string | null} [ns] Namespace URI.
   */
  constructor(doc, tag, ns = null) {
    this.ownerDocument = doc;
    this.tagName = tag.toUpperCase();
    this.namespaceURI = ns;
    /** @type {(FakeElement | string)[]} */
    this.childNodes = [];
    /** @type {FakeElement | null} */
    this.parentNode = null;
    /** @type {Map<string, string>} */
    this.attributes = new Map();
    /** @type {Record<string, string>} */
    this.dataset = {};
    /** @type {Map<string, Function[]>} */
    this.listeners = new Map();
    this.hidden = false;
    this.value = '';
    this.lang = '';
    /** @type {Record<string, string>} Inline style as the CSSOM sets it. */
    this.style = {};
    /** The box `getBoundingClientRect` reports; tests set it. */
    this.rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    this.offsetWidth = 0;
    this.offsetHeight = 0;
    /** Whether focus on this element counts as keyboard focus (`:focus-visible`). */
    this.focusVisible = false;
    const classes = new Set();
    this.classes = classes;
    this.classList = {
      /** @param {...string} names Classes. */
      add: (...names) => {
        for (const name of names) classes.add(name);
      },
      /** @param {...string} names Classes. */
      remove: (...names) => {
        for (const name of names) classes.delete(name);
      },
      /** @param {string} name Class. */
      contains: (name) => classes.has(name),
      /**
       * @param {string} name Class.
       * @param {boolean} [force] Wanted state.
       */
      toggle: (name, force) => {
        const on = force ?? !classes.has(name);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    };
  }

  /** @returns {string} The id. */
  get id() {
    return this.attributes.get('id') ?? '';
  }

  /** @returns {string} The classes, space-separated. */
  get className() {
    return [...this.classes].join(' ');
  }

  /**
   * @param {string} name Attribute name.
   * @param {unknown} value Its value.
   */
  setAttribute(name, value) {
    const text = String(value);
    if (name === 'class') {
      this.classes.clear();
      for (const c of text.split(/\s+/).filter(Boolean)) this.classes.add(c);
    }
    this.attributes.set(name, text);
  }

  /**
   * @param {string} name Attribute name.
   * @returns {string | null} Its value.
   */
  getAttribute(name) {
    if (name === 'class') return this.className;
    return this.attributes.get(name) ?? null;
  }

  /** @param {string} name Attribute name. */
  removeAttribute(name) {
    if (name === 'class') this.classes.clear();
    this.attributes.delete(name);
  }

  /** @returns {object} The box the test set in `rect`. */
  getBoundingClientRect() {
    return this.rect;
  }

  /**
   * Whether the element matches a selector; the fakes know `:focus-visible`.
   *
   * @param {string} selector The selector.
   * @returns {boolean} The answer.
   */
  matches(selector) {
    if (selector !== ':focus-visible') {
      throw new Error(`the fakes cannot match ${selector}`);
    }
    return this.focusVisible && this.ownerDocument.activeElement === this;
  }

  /** @returns {FakeElement[]} The element children. */
  get children() {
    return /** @type {FakeElement[]} */ (this.childNodes.filter((n) => typeof n !== 'string'));
  }

  /** @returns {FakeElement | null} The parent. */
  get parentElement() {
    return this.parentNode;
  }

  /** @returns {string} All text below. */
  get textContent() {
    return this.childNodes.map((n) => (typeof n === 'string' ? n : n.textContent)).join('');
  }

  /** @param {string} text New sole text. */
  set textContent(text) {
    this.replaceChildren(String(text));
  }

  /** @param {...(FakeElement | string)} nodes Nodes to add at the end. */
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node !== 'string') {
        node.remove();
        node.parentNode = this;
      }
      this.childNodes.push(node);
    }
  }

  /** @param {...(FakeElement | string)} nodes The new children. */
  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.childNodes = [];
    this.append(...nodes);
  }

  /** Take the element out of its parent. */
  remove() {
    const parent = this.parentNode;
    if (parent) {
      parent.childNodes = parent.childNodes.filter((n) => n !== this);
      this.parentNode = null;
    }
  }

  /** @param {FakeElement} node The element to put in this one's place. */
  replaceWith(node) {
    const parent = /** @type {FakeElement} */ (this.parentNode);
    const at = parent.childNodes.indexOf(this);
    node.remove();
    parent.childNodes.splice(at, 1, node);
    node.parentNode = parent;
    this.parentNode = null;
  }

  /**
   * @param {string} type Event type.
   * @param {Function} fn Listener.
   */
  addEventListener(type, fn) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  /**
   * Call the listeners of an event type.
   *
   * @param {string} type Event type.
   * @param {object} [init] Extra event fields, such as `key`.
   * @returns {any} The event, to check what the listeners did with it.
   */
  dispatch(type, init = {}) {
    const event = fakeEvent(type, this, init);
    for (const fn of this.listeners.get(type) ?? []) fn(event);
    return event;
  }

  /** Click the element. */
  click() {
    this.dispatch('click');
  }

  /** Focus the element. */
  focus() {
    this.ownerDocument.activeElement = this;
  }

  /**
   * Every element below that passes a test, in tree order.
   *
   * @param {(el: FakeElement) => boolean} test The test.
   * @returns {FakeElement[]} The elements.
   */
  findAll(test) {
    /** @type {FakeElement[]} */
    const out = [];
    for (const child of this.children) {
      if (test(child)) out.push(child);
      out.push(...child.findAll(test));
    }
    return out;
  }

  /**
   * Every element below with a class.
   *
   * @param {string} name The class.
   * @returns {FakeElement[]} The elements.
   */
  all(name) {
    return this.findAll((el) => el.classList.contains(name));
  }

  /**
   * The first element below with a class.
   *
   * @param {string} name The class.
   * @returns {FakeElement | null} The element.
   */
  one(name) {
    return this.all(name)[0] ?? null;
  }

  /**
   * Every element below with a tag.
   *
   * @param {string} tag The tag name.
   * @returns {FakeElement[]} The elements.
   */
  tags(tag) {
    return this.findAll((el) => el.tagName === tag.toUpperCase());
  }
}

/** A document whose elements with ids come into being on first request. */
export class FakeDocument {
  constructor() {
    /** @type {Map<string, FakeElement>} */
    this.registry = new Map();
    /** Ids the code asked for. */
    this.requested = new Set();
    /** Ids that `getElementById` reports as absent. */
    this.missing = new Set();
    this.documentElement = new FakeElement(this, 'html');
    this.body = new FakeElement(this, 'body');
    /** @type {FakeElement} */
    this.activeElement = this.body;
    this.title = '';
    /** @type {Map<string, Function[]>} */
    this.listeners = new Map();
  }

  /**
   * @param {string} tag Tag name.
   * @returns {FakeElement} A new element.
   */
  createElement(tag) {
    return new FakeElement(this, tag);
  }

  /**
   * @param {string} ns Namespace URI.
   * @param {string} tag Tag name.
   * @returns {FakeElement} A new element.
   */
  createElementNS(ns, tag) {
    return new FakeElement(this, tag, ns);
  }

  /**
   * @param {string} id The id.
   * @returns {FakeElement | null} The element with the id.
   */
  getElementById(id) {
    this.requested.add(id);
    if (this.missing.has(id)) return null;
    let found = this.registry.get(id);
    if (!found) {
      found = new FakeElement(this, 'div');
      found.setAttribute('id', id);
      this.registry.set(id, found);
    }
    return found;
  }

  /**
   * The element with an id, for assertions.
   *
   * @param {string} id The id.
   * @returns {FakeElement} The element.
   */
  $(id) {
    return /** @type {FakeElement} */ (this.getElementById(id));
  }

  /**
   * @param {string} type Event type.
   * @param {Function} fn Listener.
   */
  addEventListener(type, fn) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  /**
   * Call the document's listeners of an event type, as an event of the
   * focused element that bubbled up.
   *
   * @param {string} type Event type.
   * @param {object} [init] Extra event fields, such as `key`.
   * @returns {any} The event.
   */
  dispatch(type, init = {}) {
    const event = fakeEvent(type, this.activeElement, init);
    for (const fn of this.listeners.get(type) ?? []) fn(event);
    return event;
  }
}

/** A `Storage` held in memory. */
export class FakeStorage {
  constructor() {
    /** @type {Map<string, string>} */
    this.map = new Map();
  }

  /**
   * @param {string} key Key.
   * @returns {string | null} The value.
   */
  getItem(key) {
    return this.map.get(key) ?? null;
  }

  /**
   * @param {string} key Key.
   * @param {string} value Value.
   */
  setItem(key, value) {
    this.map.set(key, String(value));
  }
}

/**
 * A window around a fake document.
 *
 * @param {object} [options] What to put in.
 * @param {unknown} [options.stock] Body of `data/stock.json`; the fixture when left out.
 * @param {number} [options.status] HTTP status of the stock.
 * @param {string[]} [options.languages] Browser languages.
 * @param {FakeStorage | null} [options.storage] Storage; a fresh one when left out.
 * @param {boolean} [options.wide] Whether the wide layout's media query matches; it does when left out.
 * @returns {{ window: any, document: FakeDocument, storage: FakeStorage | null, requests: string[], layout: { wide: boolean, listeners: (() => void)[] } }}
 *   The window, its document and storage, the addresses it fetched, and its layout.
 */
export function fakeWindow(options = {}) {
  const document = new FakeDocument();
  const storage = options.storage === undefined ? new FakeStorage() : options.storage;
  /** @type {string[]} */
  const requests = [];
  /** The layout the media query reports, and who listens to it; tests flip `wide`. */
  const layout = { wide: options.wide ?? true, listeners: /** @type {(() => void)[]} */ ([]) };
  const status = options.status ?? 200;
  const body = options.stock ?? fixtureStock();
  // What the page has of the window's width: a classic scrollbar takes 15 px.
  Object.assign(document.documentElement, { clientWidth: 1425 });
  const window = {
    document,
    localStorage: storage,
    innerWidth: 1440,
    innerHeight: 900,
    scrollX: 0,
    scrollY: 0,
    /** @param {string} query A media query. */
    matchMedia: (query) => ({
      media: query,
      matches: layout.wide,
      /**
       * @param {string} _type Event type, `change`.
       * @param {() => void} listener The listener.
       */
      addEventListener: (_type, listener) => layout.listeners.push(listener),
    }),
    navigator: { languages: options.languages ?? ['en-US'], language: 'en-US' },
    /** @param {string} url Address. */
    fetch: async (url) => {
      requests.push(url);
      return { ok: status === 200, status, json: async () => body };
    },
  };
  return { window, document, storage, requests, layout };
}

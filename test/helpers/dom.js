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

/** The 12-item stock of the acceptance fixture (ACCEPTANCE, Setup). */
export const STOCK_TEXT = readFileSync(new URL('./stock.json', import.meta.url), 'utf8');

/**
 * A fresh copy of the acceptance stock.
 *
 * @returns {any} The stock.
 */
export function fixtureStock() {
  return JSON.parse(STOCK_TEXT);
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
   */
  dispatch(type, init = {}) {
    const event = { type, target: this, ...init };
    for (const fn of this.listeners.get(type) ?? []) fn(event);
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
   * Call the document's listeners of an event type.
   *
   * @param {string} type Event type.
   * @param {object} [init] Extra event fields, such as `key`.
   */
  dispatch(type, init = {}) {
    const event = { type, target: this.activeElement, ...init };
    for (const fn of this.listeners.get(type) ?? []) fn(event);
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
 * @returns {{ window: any, document: FakeDocument, storage: FakeStorage | null, requests: string[] }}
 *   The window, its document and storage, and the addresses it fetched.
 */
export function fakeWindow(options = {}) {
  const document = new FakeDocument();
  const storage = options.storage === undefined ? new FakeStorage() : options.storage;
  /** @type {string[]} */
  const requests = [];
  const status = options.status ?? 200;
  const body = options.stock ?? fixtureStock();
  const window = {
    document,
    localStorage: storage,
    navigator: { languages: options.languages ?? ['en-US'], language: 'en-US' },
    /** @param {string} url Address. */
    fetch: async (url) => {
      requests.push(url);
      return { ok: status === 200, status, json: async () => body };
    },
  };
  return { window, document, storage, requests };
}

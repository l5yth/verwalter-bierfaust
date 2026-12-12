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
 * Texts of the page in English and German, and the choice of language.
 *
 * @module i18n
 */

/** Key under which the visitor's language choice is stored. */
export const STORAGE_KEY = 'verwalter-bierfaust.lang';

/**
 * The texts of one language.
 *
 * @typedef {object} Strings
 * @property {string} locale Locale of dates and name sorting.
 * @property {string[]} units Unit letters for gold, silver and copper.
 * @property {(faction: string, ruleset: string) => string} eyebrow Eyebrow from faction and ruleset.
 * @property {string} eyebrowShort Eyebrow of the narrow header.
 * @property {(banker: string, city: string) => string} kept Deposit line from banker and city.
 * @property {(guild: string) => string} crest Crest description from the guild name.
 * @property {string} banner Banner description.
 * @property {(guild: string) => string} title Document title from the guild name.
 * @property {string} language Label of the language switch.
 * @property {string} totals Label of the totals.
 * @property {string} stStock Label of the stock tile.
 * @property {(n: number) => string} itemsWord The word after an item count.
 * @property {(n: number) => string} itemsLine Items, as in `12 items`.
 * @property {(n: number) => string} unitsLine Units, as in `125 units`.
 * @property {(n: number) => string} free Free slots, as in `34 slots free`.
 * @property {string} stAh Label of the auction tile.
 * @property {string} stVendor Label of the vendor tile.
 * @property {string} stCoin Label of the coin tile.
 * @property {string} coinNote Note of the coin tile.
 * @property {(priced: number, all: number) => string} priced Priced items out of all.
 * @property {string} frame Heading of the vault.
 * @property {(time: string) => string} snapshot Snapshot line from its time.
 * @property {string} search Placeholder of the search field in the wide layout.
 * @property {string} searchShort Placeholder of the search field in the narrow layout.
 * @property {string} searchAria Accessible name of the search field.
 * @property {string} clear Accessible name of the button that empties the search.
 * @property {(matches: number, all: number) => string} hits Matches out of all, in the field.
 * @property {(matches: number, all: number) => string} match Matches out of all, above the narrow bag.
 * @property {string} valueBy Label of the value switch.
 * @property {string} ah Auction basis.
 * @property {string} vendor Vendor basis.
 * @property {string} sort Accessible name of the sort menu.
 * @property {(order: string) => string} sortBtn Face of the sort menu, from the order.
 * @property {string} sValue Sort by value.
 * @property {string} sCount Sort by count.
 * @property {string} sName Sort by name.
 * @property {string} sQuality Sort by quality.
 * @property {string} view Label of the view switch.
 * @property {string} bag Bag view.
 * @property {string} list List view.
 * @property {string} filter Label of the type chips.
 * @property {string} types Accessible name of the type menu.
 * @property {string} allTypes Face of the type menu while no type is chosen.
 * @property {Record<string, string>} cats Type labels by key.
 * @property {string[]} quality Quality names, 0 to 5.
 * @property {Record<string, string>} loc Location labels by key.
 * @property {Record<string, string>} rulesets Ruleset labels by key.
 * @property {Record<string, string>} factions Faction names by lower-case key.
 * @property {string} count Count label.
 * @property {(n: number) => string} inStock Units in stock, as in `51 in stock`.
 * @property {string} where Location label.
 * @property {string} item Item label.
 * @property {string} price Price column.
 * @property {string} each Each column.
 * @property {string} eachLc The word after a price each, as in `1s 40c each`.
 * @property {string} total Total column.
 * @property {string} na Text for no price.
 * @property {string} wowhead Wowhead link.
 * @property {string} umbralOpen Link to the item's Umbral Market page.
 * @property {string} close Close button.
 * @property {string} release Accessible name of the button that releases the pinned item.
 * @property {string} noHits Text when nothing matches.
 * @property {(banker: string) => string} empty Text for an empty vault, from the banker.
 * @property {string[]} th List column headings.
 * @property {(shown: number, all: number) => string} shown Rows shown out of all.
 * @property {string} showAll Show all button.
 * @property {(faction: string, region: string, ruleset: string, time: string) => string} srcAh Auction source line.
 * @property {(time: string) => string} srcVendor Vendor source line; it names lagerbuch once.
 * @property {string} umbral Text of the Umbral Market link.
 * @property {string} repo Text of the link to the page's own repository.
 * @property {string} loading Text while the stock loads.
 * @property {string} failed Text when the stock does not load.
 */

/** @type {Strings} */
const EN = {
  locale: 'en-GB',
  units: ['g', 's', 'c'],
  eyebrow: (faction, ruleset) => `Temporary guild bank · ${faction} · ${ruleset}`,
  eyebrowShort: 'Temporary guild bank',
  kept: (banker, city) => `Kept by ${banker} in ${city}. Deposit by in-game mail to that name.`,
  crest: (guild) => `Crest of ${guild}, a golden rooster`,
  banner:
    'Verwalter Bierfaust, an orc in a white blouse and a blue skirt, standing before a stone wall in Orgrimmar',
  title: (guild) => `${guild}, guild bank`,
  language: 'Language',
  totals: 'Totals',
  stStock: 'Stock',
  itemsWord: (n) => (n === 1 ? 'item' : 'items'),
  itemsLine: (n) => `${n} ${n === 1 ? 'item' : 'items'}`,
  unitsLine: (n) => `${n} ${n === 1 ? 'unit' : 'units'}`,
  free: (n) => `${n} ${n === 1 ? 'slot free' : 'slots free'}`,
  stAh: 'Auction value',
  stVendor: 'Vendor value',
  stCoin: 'Coin',
  coinNote: 'carried by the banker',
  priced: (a, b) => `${a} of ${b} ${b === 1 ? 'item' : 'items'} priced`,
  frame: 'The vault, one bag',
  snapshot: (time) => `Snapshot of ${time}`,
  search: 'Search: name, type, quality',
  searchShort: 'Search',
  searchAria: 'Search items by English or German name, type, quality or item ID',
  clear: 'Clear the search',
  hits: (a, b) => `${a} of ${b}`,
  match: (a, b) => `${a} of ${b} ${a === 1 ? 'matches' : 'match'}`,
  valueBy: 'Value by',
  ah: 'Auction',
  vendor: 'Vendor',
  sort: 'Sort',
  sortBtn: (order) => `Sort: ${order}`,
  sValue: 'Value',
  sCount: 'Count',
  sName: 'Name',
  sQuality: 'Quality',
  view: 'View',
  bag: 'Bag',
  list: 'List',
  filter: 'Filter by type',
  types: 'Type',
  allTypes: 'All types',
  cats: {
    all: 'All',
    cloth: 'Cloth',
    leather: 'Leather',
    herb: 'Herbs',
    ore: 'Ore & Stone',
    gem: 'Gems',
    ench: 'Enchanting',
    meat: 'Meat & Fish',
    cons: 'Consumables',
    gear: 'Gear',
    other: 'Other',
  },
  quality: ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'],
  loc: { bank: 'Bank', bags: 'Bags', mail: 'Mail', auctions: 'On auction', void: 'Void storage' },
  rulesets: {
    rp: 'RP ruleset',
    pvp: 'PvP ruleset',
    normal: 'Normal ruleset',
    rppvp: 'RP-PvP ruleset',
  },
  factions: { horde: 'Horde', alliance: 'Alliance' },
  count: 'Count',
  inStock: (n) => `${n} in stock`,
  where: 'Where',
  item: 'Item',
  price: 'Price',
  each: 'Each',
  eachLc: 'each',
  total: 'Total',
  na: 'n/a',
  wowhead: 'Open on Wowhead',
  umbralOpen: 'Open on Umbral Market',
  close: 'Close',
  release: 'Release the item',
  noHits: 'Nothing in the vault matches.',
  empty: (banker) => `The vault is empty. Mail items to ${banker} to stock it.`,
  th: ['Item', 'Type', 'Count', 'Auction each', 'Auction total', 'Vendor each', 'Vendor total'],
  shown: (a, b) => `${a} of ${b} ${b === 1 ? 'item' : 'items'} shown`,
  showAll: 'Show all',
  srcAh: (faction, region, ruleset, time) =>
    `Auction prices: ${faction} auction house, ${region}, ${ruleset}, scan of ${time}.`,
  srcVendor: (time) =>
    `Vendor prices: Umbral Market item data. Counts and coin: lagerbuch snapshot of ${time}.`,
  umbral: 'Data by Umbral Market',
  repo: 'This page on GitHub',
  loading: 'Opening the vault.',
  failed: 'The stock could not be loaded.',
};

/** @type {Strings} */
const DE = {
  locale: 'de-DE',
  units: ['g', 's', 'k'],
  eyebrow: (faction, ruleset) => `Vorläufige Gildenbank · ${faction} · ${ruleset}`,
  eyebrowShort: 'Vorläufige Gildenbank',
  kept: (banker, city) =>
    `Verwaltet von ${banker} in ${city}. Einlagen per Ingame-Post an diesen Namen.`,
  crest: (guild) => `Wappen von ${guild}, ein goldener Hahn`,
  banner:
    'Verwalter Bierfaust, ein Orc in weißer Bluse und blauem Rock, vor einer Steinmauer in Orgrimmar',
  title: (guild) => `${guild}, Gildenbank`,
  language: 'Sprache',
  totals: 'Summen',
  stStock: 'Bestand',
  itemsWord: (n) => (n === 1 ? 'Gegenstand' : 'Gegenstände'),
  itemsLine: (n) => `${n} ${n === 1 ? 'Gegenstand' : 'Gegenstände'}`,
  unitsLine: (n) => `${n} Stück`,
  free: (n) => `${n} ${n === 1 ? 'Platz frei' : 'Plätze frei'}`,
  stAh: 'Auktionswert',
  stVendor: 'Händlerwert',
  stCoin: 'Münzen',
  coinNote: 'beim Bankier',
  priced: (a, b) => `${a} von ${b} ${b === 1 ? 'Gegenstand' : 'Gegenständen'} bepreist`,
  frame: 'Der Tresor, ein Beutel',
  snapshot: (time) => `Stand vom ${time}`,
  search: 'Suche: Name, Art, Qualität',
  searchShort: 'Suchen',
  searchAria:
    'Gegenstände nach deutschem oder englischem Namen, Art, Qualität oder Gegenstands-ID suchen',
  clear: 'Suche leeren',
  hits: (a, b) => `${a} von ${b}`,
  match: (a, b) => `${a} von ${b} ${a === 1 ? 'passt' : 'passen'}`,
  valueBy: 'Wert nach',
  ah: 'Auktion',
  vendor: 'Händler',
  sort: 'Sortierung',
  sortBtn: (order) => `Sortierung: ${order}`,
  sValue: 'Wert',
  sCount: 'Anzahl',
  sName: 'Name',
  sQuality: 'Qualität',
  view: 'Ansicht',
  bag: 'Beutel',
  list: 'Liste',
  filter: 'Nach Art filtern',
  types: 'Art',
  allTypes: 'Alle Arten',
  cats: {
    all: 'Alle',
    cloth: 'Stoff',
    leather: 'Leder',
    herb: 'Kräuter',
    ore: 'Erz & Stein',
    gem: 'Edelsteine',
    ench: 'Verzauberkunst',
    meat: 'Fleisch & Fisch',
    cons: 'Verbrauchbares',
    gear: 'Ausrüstung',
    other: 'Sonstiges',
  },
  quality: ['Schlecht', 'Gewöhnlich', 'Ungewöhnlich', 'Selten', 'Episch', 'Legendär'],
  loc: { bank: 'Bank', bags: 'Taschen', mail: 'Post', auctions: 'In Auktion', void: 'Leerenlager' },
  rulesets: {
    rp: 'RP-Regelwerk',
    pvp: 'PvP-Regelwerk',
    normal: 'Normal-Regelwerk',
    rppvp: 'RP-PvP-Regelwerk',
  },
  factions: { horde: 'Horde', alliance: 'Allianz' },
  count: 'Anzahl',
  inStock: (n) => `${n} auf Lager`,
  where: 'Lagerort',
  item: 'Gegenstand',
  price: 'Preis',
  each: 'Je Stück',
  eachLc: 'je Stück',
  total: 'Gesamt',
  na: 'k. A.',
  wowhead: 'Auf Wowhead öffnen',
  umbralOpen: 'Auf Umbral Market öffnen',
  close: 'Schließen',
  release: 'Gegenstand lösen',
  noHits: 'Nichts im Tresor passt dazu.',
  empty: (banker) => `Der Tresor ist leer. Schickt Gegenstände per Post an ${banker}.`,
  th: [
    'Gegenstand',
    'Art',
    'Anzahl',
    'Auktion je Stück',
    'Auktion gesamt',
    'Händler je Stück',
    'Händler gesamt',
  ],
  shown: (a, b) => `${a} von ${b} ${b === 1 ? 'Gegenstand' : 'Gegenständen'} gezeigt`,
  showAll: 'Alle zeigen',
  srcAh: (faction, region, ruleset, time) =>
    `Auktionspreise: Auktionshaus der ${faction}, ${region}, ${ruleset}, Scan vom ${time}.`,
  srcVendor: (time) =>
    `Händlerpreise: Gegenstandsdaten von Umbral Market. Anzahl und Münzen: lagerbuch-Stand vom ${time}.`,
  umbral: 'Daten von Umbral Market',
  repo: 'Diese Seite auf GitHub',
  loading: 'Der Tresor wird geöffnet.',
  failed: 'Der Bestand konnte nicht geladen werden.',
};

/** The texts by language. */
export const STR = { en: EN, de: DE };

/**
 * The texts of a language, English for anything else.
 *
 * @param {string} lang `en` or `de`.
 * @returns {Strings} The texts.
 */
export function strings(lang) {
  return lang === 'de' ? DE : EN;
}

/**
 * The page language: a stored choice, else German when the browser's first
 * language is German, else English.
 *
 * @param {string | null} stored The stored choice, if any.
 * @param {readonly string[]} languages The browser's languages, most wanted first.
 * @returns {string} `en` or `de`.
 */
export function pickLanguage(stored, languages) {
  if (stored === 'en' || stored === 'de') {
    return stored;
  }
  return (languages[0] ?? '').toLowerCase().startsWith('de') ? 'de' : 'en';
}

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
 * @file Unit tests of the page texts and the choice of language.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pickLanguage, STR, strings } from '../../../src/js/i18n.js';

test('pickLanguage prefers the stored choice, then a German browser, then English', () => {
  assert.equal(pickLanguage('de', ['en-US']), 'de');
  assert.equal(pickLanguage('en', ['de-DE']), 'en');
  assert.equal(pickLanguage(null, ['de-DE', 'en']), 'de');
  assert.equal(pickLanguage(null, ['DE']), 'de');
  assert.equal(pickLanguage(null, ['en-US', 'de']), 'en');
  assert.equal(pickLanguage('fr', ['fr-FR']), 'en');
  assert.equal(pickLanguage(null, []), 'en');
});

test('strings gives German for de and English for anything else', () => {
  assert.equal(strings('de'), STR.de);
  assert.equal(strings('en'), STR.en);
  assert.equal(strings('fr'), STR.en);
});

test('both languages have the same keys', () => {
  assert.deepEqual(Object.keys(STR.de).sort(), Object.keys(STR.en).sort());
  assert.deepEqual(Object.keys(STR.de.cats), Object.keys(STR.en.cats));
});

test('English texts of the header, tiles and footer', () => {
  const s = STR.en;
  assert.equal(s.eyebrow('Horde', 'RP ruleset'), 'Temporary guild bank · Horde · RP ruleset');
  assert.equal(
    s.kept('Verwalter Bierfaust', 'Orgrimmar'),
    'Kept by Verwalter Bierfaust in Orgrimmar. Deposit by in-game mail to that name.',
  );
  assert.equal(s.crest('Zum Goldenen Hahn'), 'Crest of Zum Goldenen Hahn, a golden rooster');
  assert.equal(s.title('Zum Goldenen Hahn'), 'Zum Goldenen Hahn, guild bank');
  assert.equal(`12 ${s.itemsWord(12)}`, '12 items');
  assert.equal(`1 ${s.itemsWord(1)}`, '1 item');
  assert.equal(s.unitsLine(125), '125 units');
  assert.equal(s.unitsLine(1), '1 unit');
  assert.equal(s.priced(10, 12), '10 of 12 items priced');
  assert.equal(s.priced(1, 1), '1 of 1 item priced');
  assert.equal(s.snapshot('11 Dec 2026, 11:31'), 'Snapshot of 11 Dec 2026, 11:31');
  assert.equal(s.shown(12, 12), '12 of 12 items shown');
  assert.equal(s.shown(1, 1), '1 of 1 item shown');
  assert.equal(
    s.empty('Verwalter Bierfaust'),
    'The vault is empty. Mail items to Verwalter Bierfaust to stock it.',
  );
  assert.equal(
    s.srcAh('Horde', 'EU', 'RP ruleset', '11 Dec 2026, 12:00 CET'),
    'Auction prices: Horde auction house, EU, RP ruleset, scan of 11 Dec 2026, 12:00 CET.',
  );
  assert.equal(
    s.srcVendor('11 Dec 2026, 11:31'),
    'Vendor prices: Umbral Market item data. Counts and coin: lagerbuch snapshot of 11 Dec 2026, 11:31.',
  );
});

test('German texts of the header, tiles and footer', () => {
  const s = STR.de;
  assert.equal(s.eyebrow('Horde', 'RP-Regelwerk'), 'Vorläufige Gildenbank · Horde · RP-Regelwerk');
  assert.equal(
    s.kept('Verwalter Bierfaust', 'Orgrimmar'),
    'Verwaltet von Verwalter Bierfaust in Orgrimmar. Einlagen per Ingame-Post an diesen Namen.',
  );
  assert.equal(s.crest('Zum Goldenen Hahn'), 'Wappen von Zum Goldenen Hahn, ein goldener Hahn');
  assert.equal(s.title('Zum Goldenen Hahn'), 'Zum Goldenen Hahn, Gildenbank');
  assert.equal(`12 ${s.itemsWord(12)}`, '12 Gegenstände');
  assert.equal(`1 ${s.itemsWord(1)}`, '1 Gegenstand');
  assert.equal(s.unitsLine(125), '125 Stück');
  assert.equal(s.priced(10, 12), '10 von 12 Gegenständen bepreist');
  assert.equal(s.priced(1, 1), '1 von 1 Gegenstand bepreist');
  assert.equal(s.snapshot('11. Dez. 2026, 11:31'), 'Stand vom 11. Dez. 2026, 11:31');
  assert.equal(s.shown(25, 30), '25 von 30 Gegenständen gezeigt');
  assert.equal(s.shown(1, 1), '1 von 1 Gegenstand gezeigt');
  assert.equal(
    s.empty('Verwalter Bierfaust'),
    'Der Tresor ist leer. Schickt Gegenstände per Post an Verwalter Bierfaust.',
  );
  assert.equal(
    s.srcAh('Horde', 'EU', 'RP-Regelwerk', '11. Dez. 2026, 12:00 MEZ'),
    'Auktionspreise: Auktionshaus der Horde, EU, RP-Regelwerk, Scan vom 11. Dez. 2026, 12:00 MEZ.',
  );
  assert.equal(
    s.srcVendor('11. Dez. 2026, 11:31'),
    'Händlerpreise: Gegenstandsdaten von Umbral Market. Anzahl und Münzen: lagerbuch-Stand vom 11. Dez. 2026, 11:31.',
  );
});

test('type labels name the ten types in both languages', () => {
  assert.deepEqual(Object.values(STR.en.cats), [
    'All',
    'Cloth',
    'Leather',
    'Herbs',
    'Ore & Stone',
    'Gems',
    'Enchanting',
    'Meat & Fish',
    'Consumables',
    'Gear',
    'Other',
  ]);
  assert.deepEqual(Object.values(STR.de.cats), [
    'Alle',
    'Stoff',
    'Leder',
    'Kräuter',
    'Erz & Stein',
    'Edelsteine',
    'Verzauberkunst',
    'Fleisch & Fisch',
    'Verbrauchbares',
    'Ausrüstung',
    'Sonstiges',
  ]);
});

test('RD3 the texts of search, menus, free slots and the pinned item in both languages', () => {
  const { en, de } = STR;
  assert.equal(en.search, 'Search: name, type, quality');
  assert.equal(de.search, 'Suche: Name, Art, Qualität');
  assert.equal(en.searchShort, 'Search');
  assert.equal(de.searchShort, 'Suchen');
  assert.equal(en.searchAria, 'Search items by English or German name, type, quality or item ID');
  assert.equal(
    de.searchAria,
    'Gegenstände nach deutschem oder englischem Namen, Art, Qualität oder Gegenstands-ID suchen',
  );
  assert.equal(en.clear, 'Clear the search');
  assert.equal(de.clear, 'Suche leeren');
  assert.equal(en.hits(9, 55), '9 of 55');
  assert.equal(de.hits(9, 55), '9 von 55');
  assert.equal(en.match(9, 55), '9 of 55 match');
  assert.equal(en.match(1, 55), '1 of 55 matches');
  assert.equal(de.match(9, 55), '9 von 55 passen');
  assert.equal(de.match(1, 55), '1 von 55 passt');
  assert.equal(en.noHits, 'Nothing in the vault matches.');
  assert.equal(de.noHits, 'Nichts im Tresor passt dazu.');
  assert.equal(en.allTypes, 'All types');
  assert.equal(de.allTypes, 'Alle Arten');
  assert.equal(en.sortBtn('Value'), 'Sort: Value');
  assert.equal(de.sortBtn('Wert'), 'Sortierung: Wert');
  assert.equal(en.inStock(3), '3 in stock');
  assert.equal(de.inStock(3), '3 auf Lager');
  assert.equal(en.eachLc, 'each');
  assert.equal(de.eachLc, 'je Stück');
  assert.equal(en.free(34), '34 slots free');
  assert.equal(en.free(1), '1 slot free');
  assert.equal(de.free(34), '34 Plätze frei');
  assert.equal(de.free(1), '1 Platz frei');
  assert.equal(en.itemsLine(55), '55 items');
  assert.equal(en.itemsLine(1), '1 item');
  assert.equal(de.itemsLine(55), '55 Gegenstände');
  assert.equal(de.itemsLine(1), '1 Gegenstand');
  assert.equal(en.release, 'Release the item');
  assert.equal(de.release, 'Gegenstand lösen');
});

test('no text speaks of stacks, samples or an upload page', () => {
  for (const s of Object.values(STR)) {
    const all = JSON.stringify(s);
    assert.doesNotMatch(all, /stack|sample|publish a snapshot/i);
  }
});

<!--
SPDX-FileCopyrightText: 2026-2027 l5yth
SPDX-License-Identifier: Apache-2.0
-->

# verwalter-bierfaust

Stock and value of the temporary guild bank of Zum Goldenen Hahn, kept by
Verwalter Bierfaust on RP (EU, Horde).

Live page: https://l5yth.github.io/verwalter-bierfaust/

## Publish a snapshot

1. Log out of the game, or type `/reload`, so the game writes `Syndicator.lua`.
2. In the repository root, run:

   ```bash
   lagerbuch Syndicator.lua -c "Verwalter Bierfaust-RP" -s equipped,guild,warband -o data/inventory.json
   ```

   Replace `Syndicator.lua` with its full path:
   `<WoW>/_forever_/WTF/Account/<ACCOUNT>/SavedVariables/Syndicator.lua`.
   Do not copy the file into the repository.
3. Commit `data/inventory.json` and push it to `main`.

The workflow publishes the page after each push to `main` and every day at
05:23 UTC with fresh prices.

## One-time setup

1. Open Settings, Pages.
2. Set Source to GitHub Actions.

## Build and view locally

```bash
npm ci
npm run build
npm run serve
```

Open http://127.0.0.1:8080/verwalter-bierfaust/.

Without network, from the test fixture:

```bash
node scripts/build.mjs --fixtures test/fixtures/acceptance --inventory test/fixtures/acceptance/inventory.json
npm run serve
```

## Checks

```bash
npm run check
```

Needs Node.js 24 or later, and Chromium or Google Chrome on `PATH`.

## Data

- Prices, item names, item types and item texts: Umbral Market, https://umbralmarket.com/forever
- Icons: Blizzard's icon server, copied into the site at build time.
- Counts and coin: the lagerbuch snapshot in `data/inventory.json`.

## License

Apache-2.0, see `LICENSE`. Fonts: SIL Open Font License 1.1, see `src/fonts/`.
The banner `src/img/banner.jpg` and the item icons the build copies are Blizzard Entertainment artwork and not covered by the Apache-2.0 license.

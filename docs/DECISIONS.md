# Decisions

One entry per decision: context, decision, alternatives. Newest at the bottom.

## Answers from the owner

- **Cook logs follow the library.** Logs of recipes in a household library are visible to all members, with the cook's name. Logs of recipes in a personal library are private.
- **Planning a private recipe shows only its title.** Other household members see title, servings and the shopping items, not the recipe. The plan entry offers to copy it into the household library.
- **Three verdict buttons.** Heart, thumbs up, thumbs down, as in the design draft. A taster who ate along without a verdict counts as neutral.

## Licenses

Code is AGPL-3.0, the recipe collection is CC BY 4.0. The owner may change both before publishing.

## TypeScript 6.0 instead of 7

typescript-eslint supports versions below 6.1 only, and the Expo SDK 58 template uses 6.0 as well. Alternative: TypeScript 7 without type-aware linting. Revisit when typescript-eslint supports it.

## React Native version comes from the Expo SDK

The versions in `apps/app/package.json` follow the list Expo tests SDK 58 with, not the newest releases on npm.

## Flat node_modules

pnpm runs with `nodeLinker: hoisted`, because native build scripts of React Native libraries look for packages in a flat folder. Alternative: isolated modules, which some native libraries still break with.

## Own icons instead of an icon package

The design draft contains a complete set of line icons. They live in `src/ui/Icon.tsx` and are drawn with react-native-svg. Alternative: Phosphor, which would look different from the draft and adds thousands of files.

## Light accent field is slightly lighter than in the draft

Tomato red on `#F3E1D9` reaches a contrast of 4.27, WCAG AA asks for 4.5. The field is `#F7EAE3` now (4.6), the red is unchanged. In dark mode, buttons in the accent color carry dark text for the same reason.

## Small preferences outside of SQLite on the web

Theme and language must be known before the first render. Native reads them synchronously from the key-value store of expo-sqlite, the web from localStorage.

## Server bundled with esbuild

Workspace packages are plain TypeScript sources. esbuild bundles them into one file, npm packages stay external. Alternative: compile every package separately, which adds build steps without a benefit here.

## One description of the data model for everything

The entities in `packages/contracts/src/model` describe every synced table once. The Postgres tables, the SQLite tables, the validation of incoming rows and the documentation are derived from it. Alternative: two Drizzle schemas and separate zod schemas, which drift apart.

## SQLite in the browser is used asynchronously only

expo-sqlite also offers synchronous calls. In browsers these block the page and are limited to 1 MB per answer. The app therefore talks to SQLite through a small asynchronous driver (`src/data/driver.ts`). The same interface runs on the SQLite of Node in tests.

## One browser tab at a time

SQLite in the browser locks its file. A second tab says so and can take over, the first one then steps back. Alternative: share one connection through a SharedWorker, which Chrome on Android does not support.

## All screens are part of the first download on the web

Expo Router can load screens when they are opened. Offline, screens that were never opened would be missing. The whole app is about 800 kB compressed.

## Sync receives before it sends

This way a device notices first that it lost access or that the server was restored from a backup. Details are in `docs/SYNC.md`.

## One counter row orders all revisions

Every write takes its revision from a single row and locks it until the end of the transaction. Revisions become visible in order, so a pull cannot skip one. This limits the server to one write transaction at a time, which is plenty for a few households. Alternative: a sequence, which hands out numbers before they are visible.

## Passwords with the Argon2 of Node

Node 24 and later contain Argon2id, so no native package is needed. At most two hashes run at once, because each needs 64 MB.

## Sessions are checked in the database

The access token carries the session, and the server looks it up on every request. Signing out everywhere works at once, not after 15 minutes.

## Plain http is possible in the apps

Many home servers have no certificate. Android and iOS are configured to allow http, and the app warns when the address is outside of a private network.

## Packages

- `blurhash`: short preview of photos while they load, rendered by expo-image.
- `expo-build-properties`: the only way to allow http on Android without editing generated files.
- `@electric-sql/pglite`: Postgres inside of tests, no container needed.

# Progress

To resume: read this file and `docs/SPEC.md`, then continue with "Next". Answers of the owner are at the top of `docs/DECISIONS.md`.

## Done

**M0 Foundation**

- pnpm monorepo, strict TypeScript, ESLint, Prettier, Vitest, Playwright
- Server with `/api/health`, `/api/meta`, configuration check, security headers, delivery of the web build
- Expo app with four areas, sidebar on wide screens, settings for language and appearance
- Design tokens, bundled fonts, icons and base components after `docs/design`
- Checks for copy rules, translations and color contrast
- Dockerfile, compose file, proxy examples, CI and publish workflow

**M1 Accounts, households, sync**

- One description of all 25 synced tables, with Postgres and SQLite tables, migrations and validation derived from it
- Accounts with Argon2id, rotating sessions, rate limits, invites, roles, administration, account deletion
- Policy module, tested from the view of a stranger
- Sync with outbox, hybrid clocks, merge per row or field, tombstones, access removal and recovery after a restored backup, see `docs/SYNC.md`
- Photo upload without location data in three sizes, queue on the device. The screens for photos come with M2
- Welcome, setup, invite, household, taster, account and user screens
- Browser tests for accounts, invites, offline use and a second tab
- Checked: container with Postgres 18, debug build for Android

**M2 Recipes**

- Libraries (personal, household, archive), switcher, categories with built-in values and own ones, filter, search, sorting, selection with move, copy and delete
- Recipe page with gallery, variants, scaling by servings and pan, metric and imperial, oven modes, times and temperatures in the text, diet warnings, translations in the order of the reader's recipe languages
- Editor that reads pasted text line by line, highlights amounts and ingredients, finds timers, reorders by drag or keyboard, asks before changes get lost
- Every save is a version with a change note, minor corrections, best version, comparison of any two versions, variants with diets and excluded ingredients
- Translation editor, editing in a translated language, Markdown export and sharing
- `pnpm seed:demo` and `docs/DATA_MODEL.md` with a tested JSON example
- Fixed on the way: changes made during a running sync waited up to a minute

## Next

M2b Starter collection: 12 recipe files, JSON Schema, validation and import.

## Environment notes

- Developed on Linux without Xcode: iOS projects are generated but not compiled here.
- Docker commands run through Podman.
- Browser tests with an installed Chrome: `PLAYWRIGHT_CHANNEL=chrome pnpm test:e2e`

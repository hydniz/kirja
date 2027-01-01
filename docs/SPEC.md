# Kirja Build Specification

> Kirja (Finnish for "book") is a self-hostable, offline-first recipe and cooking journal for Android, iOS, iPadOS and the web. You keep your own dishes, cook them, log how they turned out, and improve them version by version.

This document is the complete brief. Work through it until **everything in it is done**, there is no time limit. Read it fully before writing any code, and re-read the relevant section at the start of every milestone.

---

## 0. How you work on this project

### 0.1 Autonomy rules

- **Asking is allowed.** The owner is available and prefers a short question over a wrong guess on things that matter.
  - Ask when a decision changes the product for the user (behavior, data model, what a screen shows) and this spec does not settle it, or when the spec contradicts itself.
  - Do not ask about things you can decide well yourself (library choice, file structure, naming, implementation details). Decide, and record it in `docs/DECISIONS.md` (one short entry: context, decision, alternatives considered).
  - Collect questions and ask them together, each with 2 to 4 concrete options and your recommendation, instead of one question at a time. Keep working on parts that do not depend on the answer while you wait, when your environment allows it.
- **New features only with permission.** Build what this spec describes, completely. If you want to add a feature, screen, setting or integration that is not in this spec, ask first and describe it in two or three sentences (what, why, effort). Do not build it until the owner says yes. Small improvements to something the spec already describes (better empty state, keyboard shortcut for an existing action) do not need permission; list them in `PROGRESS.md`.
- **No time box.** Do not stop because a certain amount of time has passed. You are done when every milestone in section 12 is complete and the final checklist in section 14 passes.
- **Work in milestones** (section 12). Finish one before starting the next. After each milestone: typecheck, lint, run tests, build the web export, then commit.
- **Keep `PROGRESS.md` current** at the repo root: what is done, what is in progress, what is next, known problems. If your context is reset or compacted, `PROGRESS.md` + this spec must be enough to continue seamlessly. Update it before every commit.
- **Never leave the main branch broken.** If a feature cannot be finished, put it behind a feature flag or remove the half-done UI, and note it in `docs/KNOWN_ISSUES.md`.
- **No stubs in finished milestones.** No `// TODO: implement`, no fake data in production code paths, no buttons that do nothing. Test fixtures are fine.
- **Initialize git locally, commit often, but do not push** and do not create remotes. The owner publishes the repository himself.
- **Commit messages:** Conventional Commits (`feat(recipes): add version diff view`), plain English, no emoji.
- **If your session or context ends before you are done**, stop at a clean commit with `PROGRESS.md` updated so the next session can resume with "continue according to PROGRESS.md and KIRJA_SPEC.md".
- Copy this file into the repository as `docs/SPEC.md` in the first commit so it is always available to you.

### 0.2 Environment assumptions

- You may be running on macOS (with Xcode) or on Linux (without Xcode, maybe without Android SDK, maybe without Docker). Detect what is available and adapt:
  - Always required to pass: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `npx expo export -p web`, `npx expo prebuild --clean` (native project generation must succeed), and a server build.
  - If Docker is available: `docker compose build` and a smoke test (`/api/health` returns 200).
  - If Xcode / Android SDK are available: also do a debug build. If not, say so in `PROGRESS.md`.
- Use the current stable versions of all tools at the time you start (latest Expo SDK, current Node LTS, pnpm). Check versions instead of assuming them.

### 0.3 Repository must be publishable

The repository will be public on GitHub. Therefore:

- **No personal data anywhere**: no real names, e-mail addresses, domains, IP addresses, server names, API keys, tokens, or paths from the developer's machine. Use `example.com`, `kirja.example.com`, `you@example.com`.
- All configuration via environment variables. Commit `.env.example` with every variable documented; `.env` is git-ignored.
- Add a secret scan to CI (e.g. gitleaks) and run it locally before the final commit.
- No telemetry, no analytics, no crash reporting services, no external font or icon CDNs. Everything is bundled. The app talks only to the server the user configured (and the server only to the configured AI provider).
- License: **AGPL-3.0** for code (`LICENSE` file), **CC BY 4.0** for the recipe collection (`collection/LICENSE`). Note in `docs/DECISIONS.md` that the owner may change both.

---

## 1. Product overview

### 1.1 The core loop

```
 capture  ──▶  cook  ──▶  log  ──▶  improve
 (photo,       (cook mode,   (rating,     (new version,
  URL, type)    timers,       tasters,     variant, AI
                timeline)     deviations)  suggestions)
     ▲                                          │
     └──────────────────────────────────────────┘
```

Every screen and feature should serve this loop. Planning, shopping and pantry exist so that the loop is easy to run every week.

### 1.2 What makes Kirja different

These are the features most recipe apps lack. They are the reason Kirja exists and must be implemented with care, not as afterthoughts:

1. **Recipes evolve.** Each dish has variants (e.g. "Original", "Vegan", "Gluten-free", "Without cardamom"), and each variant has a linear history of immutable versions. Any two versions can be compared. One version per variant is marked as the best one and is what you see by default.
2. **The app remembers last time.** When you open a recipe or start cook mode, your notes from the last cook appear first: "Last time: too salty, use less soy sauce."
3. **Repeated-deviation detection.** If you changed the same thing in several cooks ("+ garlic" 3 of the last 4 times), the app proposes making it permanent. No AI needed.
4. **Taster memory.** Record what other people thought, including people without an account (e.g. "Mom: didn't like it"). The planner warns when you plan a dish for someone who disliked it.
5. **Multi-dish timeline.** Pick main, side and sauce, set "everything ready at 19:00", get a backward-scheduled timeline that tells you when to start what, with notifications.
6. **Unlimited parallel timers** that start from the recipe text, survive app restarts, show on the lock screen, and sync across your devices.
7. **Leftover-aware planning.** The shopping list shows exactly what the recipes need. When checking an item off you can type what you actually bought; the app computes what is left over (plus what is in the pantry) and suggests recipes for any day that use it up. *(Corrected by the owner on 2026-12-22, was: weekend recipes.)*
8. **Photo-to-recipe with verification.** Photograph a cookbook page (multiple pages possible); the result is shown side by side with the photo, with uncertain fields highlighted.
9. **Variant generation with explanations.** "Make this vegan / gluten-free / without cardamom" produces a draft with a reason for every change, reviewed as a diff before saving.
10. **Effort reality check.** Cook mode measures how long a recipe actually took you vs. what the recipe claims.
11. **Diet consistency checks.** A variant tagged "vegan" that contains butter gets a warning.
12. **Several libraries and an open collection.** Personal and shared libraries, plus a prefilled collection that grows through GitHub pull requests. AI-generated content is always labeled.
13. **Categories that work like facets.** Browse all desserts, all savory dishes, or savory mains under 30 minutes, in any library.

### 1.3 Users and households

- **Users** have accounts on a server. Every user belongs to at least one **household** (created automatically on sign-up, named e.g. "My kitchen").
- Household members share: shopping list, meal plan, pantry, taster profiles, ingredient catalog (aisles, conversions). Recipes live in **libraries** (3.2): personal libraries are private, household libraries are shared with all members, and the read-only **Kirja collection** (3.3) offers prefilled recipes from the repository (AI-generated or contributed by people on GitHub, always labeled).
- **Tasters** are household-level person profiles. A taster can be linked to a user account or be a guest profile without account (e.g. "Mom", "Paula"). Tasters can have free-text preferences ("no cilantro", "doesn't like spicy") and dietary flags.
- **First user on a fresh server becomes admin.** After that, registration is invite-only by default (invite links/codes created by admins or household owners). Env var `REGISTRATION_MODE=invite|open|closed`.
- A user can belong to multiple households and switch between them.
- **An account for someone else**: a household owner creates an account with a name only, chooses the display options for it (9.3) and shows a QR code. Whoever scans it is signed in after one tap, without an e-mail address or a password. Not available while registration is closed. *(Added by the owner on 2026-12-27.)*

---

## 2. Platforms and architecture

### 2.1 Stack (fixed decisions)

| Area | Choice |
|---|---|
| Language | TypeScript everywhere, `strict: true` |
| Monorepo | pnpm workspaces (add Turborepo only if it clearly helps) |
| Client | Expo (latest SDK), Expo Router, React Native, one codebase for iOS, iPadOS, Android, Web |
| Client storage | SQLite via `expo-sqlite` (native and web), Drizzle ORM on the client, reactive queries |
| Server | Node.js (current LTS), Hono, Drizzle ORM, PostgreSQL |
| Validation / contracts | zod schemas shared between client and server; OpenAPI generated from them |
| Background jobs | Postgres-backed queue (e.g. pg-boss), no Redis |
| Tests | Vitest for packages and server; PGlite for database tests without Docker; Playwright for web E2E and screenshots |
| i18n | i18next + react-i18next + expo-localization |
| Deployment | One app container (API + static web build) + one Postgres container, via docker compose |

If you find that one of these choices is blocked (e.g. a library does not support the current Expo SDK), choose the closest alternative and document why.

### 2.2 Repository layout

```
kirja/
├─ apps/
│  ├─ app/                 Expo app (iOS, iPadOS, Android, Web)
│  │  ├─ app/              Expo Router routes
│  │  ├─ src/ui/           own component library (no third-party UI kit)
│  │  ├─ src/theme/        design tokens
│  │  ├─ src/features/     recipes, cook, timers, plan, shopping, pantry, settings ...
│  │  ├─ src/db/           local SQLite schema, migrations, sync client
│  │  ├─ src/i18n/         de.json, en.json, setup
│  │  └─ native/           config plugins, widget / live activity targets
│  └─ server/
│     ├─ src/routes/
│     ├─ src/db/           Postgres schema, migrations
│     ├─ src/sync/
│     ├─ src/ai/           provider abstraction, prompts, schemas
│     ├─ src/jobs/
│     └─ src/media/
├─ packages/
│  ├─ core/                pure domain logic, no I/O (parser, units, scaling, diff,
│  │                       scheduler, leftovers, deviation detection, diet checks)
│  └─ contracts/           zod schemas for API, sync protocol, AI outputs
├─ collection/             community recipe collection (recipes/*.yaml, images/, README, LICENSE)
├─ docker/                 Dockerfile, compose files, example reverse proxy configs
├─ docs/                   SPEC.md, DECISIONS.md, KNOWN_ISSUES.md, SELF_HOSTING.md,
│                          BUILDING_APPS.md, IOS_FREE_ACCOUNT.md, screenshots/
├─ .github/workflows/      ci.yml, docker-publish.yml
├─ PROGRESS.md
├─ README.md               English
├─ README.de.md            German
└─ .env.example
```

`packages/core` is the heart of the app. Keep it framework-free and cover it thoroughly with unit tests.

### 2.3 Offline-first sync

The app must be fully usable without network: browsing, editing, cooking, timers, logging, shopping list check-off, planning. AI features need the server and queue up when offline.

**Design:**

- The UI reads and writes **only the local SQLite database**. Never block UI on network.
- Every syncable row has: `id` (UUIDv7, generated on the client), `owner_user_id` and/or `household_id`, `created_at`, `updated_at`, `hlc` (hybrid logical clock string set by the writing client), `deleted_at` (soft delete / tombstone), `server_rev` (bigint, monotonically increasing, assigned by server on accept).
- **Outbox:** each local write also appends a mutation to a local outbox table. A sync worker pushes outbox batches when online (on app start, on foreground, on network regain, after writes with debounce, and periodically).
- **Push:** `POST /api/sync/push` with a batch of upserts/deletes. Server validates access, applies last-writer-wins by HLC (per row; per field for shopping list items and pantry items so that two people checking items at once do not overwrite each other), assigns `server_rev`, returns accepted/rejected per mutation.
- **Pull:** `GET /api/sync/pull?cursor=<server_rev>` returns all rows the user may see with `server_rev > cursor`, paginated. Sharing changes (recipe becomes visible to household) must bump `server_rev` so the rows appear for others.
- **Immutability reduces conflicts:** recipe versions and cook sessions are append-only. Editing a recipe never mutates a version; it creates a new version. Design the schema to exploit this.
- **Media:** photos are stored locally first (file URI), recorded as a `media` row with `upload_state`. An upload queue sends them when online. EXIF metadata (especially GPS) is stripped on upload; the server generates resized variants (e.g. 320, 960, 1920 px, WebP/AVIF + JPEG fallback).
- Write the protocol down in `docs/SYNC.md` and test the merge logic in `packages/core` (or `packages/contracts`) with unit tests covering: concurrent edits, delete vs. edit, offline for days, sharing/unsharing, clock skew.
- Web: check the current requirements of `expo-sqlite` on web (WASM/OPFS; it may require COOP/COEP headers). The server must send whatever headers are needed when serving the web build. If SQLite on web proves unreliable, document the problem and pick a fallback for web only, behind the same repository interface.

### 2.4 Server address and self-hosting

Anyone can deploy their own server from the GitHub repo. Therefore:

- **Native apps:** first-run onboarding asks for the server address (`https://kirja.example.com`). "Test connection" calls `GET /api/meta`, shows server name, version and which features are enabled (e.g. AI on/off, registration mode). Remember multiple servers is not needed; one server per installation, changeable in settings (with a clear warning that local data of the old server will be removed after syncing).
- **Web app:** served by the server itself, so it uses the same origin and skips the address step.
- `GET /api/meta` is public and returns: `name`, `version`, `apiVersion`, `features: { ai, aiPhotoImport, aiVariants, aiNutrition, registration }`, `minClientVersion`. The client shows a friendly message when versions are incompatible.
- Works behind a reverse proxy (Nginx Proxy Manager, Traefik, Caddy): `TRUST_PROXY`, `PUBLIC_URL` env vars, correct handling of `X-Forwarded-*`. Provide generic example configs in `docker/examples/` (no real domains).
- Also works when reachable only over a private VPN; nothing in the app may assume a public internet address.

### 2.5 iOS without a paid Apple Developer account

The owner has a Mac but no paid Apple Developer account. Builds are installed with a free personal team via Xcode (`npx expo run:ios --device`), which re-signs every 7 days and does not allow some capabilities (notably remote push notifications).

- The base app must not depend on capabilities that require a paid account. **Local notifications are fine** and are the backbone for timers.
- Lock screen / Dynamic Island timers (Live Activities, widget extension) must be **isolated in their own module behind a build-time flag** (`KIRJA_IOS_LIVE_ACTIVITIES=1`). If the capability cannot work with a free team, the flag is off by default and the app falls back gracefully. Document exactly what works with a free vs. paid account in `docs/IOS_FREE_ACCOUNT.md`.
- Expo Go will not be enough because of native modules; use development builds (`expo prebuild`, `expo run:*`). Document building for all platforms in `docs/BUILDING_APPS.md`, including optional EAS builds.

---

## 3. Data model

Implement the same logical model on server (Postgres) and client (SQLite). Add indexes, constraints and the sync columns from 2.3 to every syncable table.

### 3.0 Documentation of the data model (required)

The data model is part of the product and must be documented so that someone new understands it in 15 minutes.

- **`docs/DATA_MODEL.md`**, written by hand and kept current:
  1. Glossary: Library, Collection, Recipe, Variant, Version, Translation, Category, Media, Cook session, Deviation, Taster, Household. One or two sentences each, with how they relate.
  2. Overview ER diagram (Mermaid `erDiagram`) of all entities, plus one smaller diagram per area (recipes, cooking, planning, accounts).
  3. Per entity: purpose, table of fields (name, type, nullable, default, description, example), relations, invariants (e.g. "versions are never updated", "exactly one best version per variant"), sync behavior (append-only, row LWW or field LWW), delete behavior (soft delete, what cascades), indexes.
  4. All enums with their values and meaning.
  5. One complete JSON example of a recipe with two variants, three versions, categories, a gallery and one cook session.
  6. How migrations work and the rule that every schema change updates this file.
- **In code:** every Drizzle table and column has a doc comment; every zod schema field has `.describe()`. These are the source for:
- **`docs/DATA_MODEL.generated.md`**, produced by `pnpm docs:schema` from the Drizzle schema and zod descriptions (tables, columns, types, relations). CI fails if it is out of date.
- `packages/contracts` exports JSON Schema for recipe files (used by the collection, 3.3) and the export format, also documented.

### 3.1 Overview

```mermaid
erDiagram
  HOUSEHOLD ||--o{ HOUSEHOLD_MEMBER : has
  USER ||--o{ HOUSEHOLD_MEMBER : is
  HOUSEHOLD ||--o{ LIBRARY : owns
  USER ||--o{ LIBRARY : owns
  LIBRARY ||--o{ RECIPE : contains
  RECIPE ||--o{ RECIPE_VARIANT : has
  RECIPE_VARIANT ||--o{ RECIPE_VERSION : has
  RECIPE_VERSION ||--o{ RECIPE_TRANSLATION : "translated as"
  RECIPE }o--o{ CATEGORY : "is in"
  RECIPE ||--o{ RECIPE_MEDIA : gallery
  MEDIA ||--o{ RECIPE_MEDIA : "used in"
  RECIPE_VERSION ||--o{ COOK_SESSION : "cooked as"
  COOK_SESSION ||--o{ TASTER_FEEDBACK : has
  TASTER ||--o{ TASTER_FEEDBACK : gives
  COOK_SESSION ||--o{ SESSION_MEDIA : photos
  HOUSEHOLD ||--o{ INGREDIENT : catalog
  HOUSEHOLD ||--o{ MEAL_PLAN_ENTRY : plans
  HOUSEHOLD ||--o{ SHOPPING_ITEM : buys
  HOUSEHOLD ||--o{ PANTRY_ITEM : stores
  USER ||--o{ TIMER : runs
```

### 3.2 Libraries

A library is a named collection of recipes. Every recipe lives in exactly one library; it can be moved or copied to another.

```
Library
 ├─ id, name, description, sort_order
 ├─ kind: personal | household | collection
 │    personal    owned by one user, private
 │    household   owned by a household, all members can read and edit
 │    collection  read-only, provided by the server (3.3)
 ├─ owner_user_id?   (personal)
 ├─ household_id?    (household)
 ├─ collection_key?  (collection, e.g. "kirja-community")
 ├─ is_default       (where new recipes go; one per user)
 └─ archived_at
```

- On sign-up a user gets a personal library "Meine Rezepte"; a new household gets "Haushalt". Users can create more (e.g. "Backen", "Von Mama").
- Visibility follows the library, so recipes have no separate visibility flag.
- The home screen can show one library or all libraries together.

### 3.3 The Kirja collection (prefilled recipes)

A collection library ships with the server and is filled from recipe files in the repository, so that people can contribute recipes through GitHub pull requests.

- Location: `collection/recipes/<slug>.yaml`, optional images in `collection/images/<slug>/`. One file per recipe: `original_language`, the texts per language (`texts.de`, `texts.en`, optional more; German and English required), categories, difficulty, servings, times, pan, ingredients, steps with timers and dependencies, variants with their own texts, and provenance. Menus in `collection/menus/<slug>.yaml`.
- Provenance in every file (required by the schema): `origin: ai | human | ai_reviewed`, `authors: [{ name, github? }]` (for AI: the model name, e.g. `{ name: "AI (claude-sonnet-5-5)" }`), `license: CC-BY-4.0`, `source?` (only for recipes the author has the right to share; never copied from copyrighted cookbooks or websites).
- `pnpm collection:validate` checks every file against the JSON Schema from `packages/contracts` (runs in CI). `pnpm collection:new` creates a template.
- `collection/README.md` and a section in `CONTRIBUTING.md` explain how to add a recipe, how to mark AI involvement honestly, and the license. Collection content is CC BY 4.0, the code stays AGPL-3.0.
- The Docker image contains the collection. On start, the server imports it into the collection library: new files create recipes, changed files (by content hash) create a new version, removed files archive the recipe. Env: `COLLECTIONS_ENABLED=true`, `COLLECTION_PATHS=/app/collection` (self-hosters can add their own folders).
- Users read collection recipes like any other, can cook them and plan them. **Saving a cook log, editing or creating a variant** copies the recipe into the user's default library first (`forked_from_recipe_id`, `forked_from_version_id`), so logs and versions stay personal. If the collection recipe changes later, the copy shows a quiet "Update in der Sammlung" link (Should-tier).
- Initial content: see 3.3.1. A starter set of 12 recipes is part of M2b; the full collection is milestone M9.

#### 3.3.1 Collection content (written by you, labeled as AI)

The collection is the first thing new users see, and it doubles as the test bed for every feature. Write it with care.

**Size and mix:** at least **80 recipes**, in batches of 10, each batch validated and committed before the next.
- **German cuisine: at least 25 recipes**, across regions and occasions, for example Käsespätzle, Maultaschen, Schwäbischer Kartoffelsalat, Linsen mit Spätzle, Zwiebelkuchen, Flammkuchen, Rinderrouladen, Sauerbraten, Königsberger Klopse, Kohlrouladen, Grünkohl, Labskaus, Bratkartoffeln, Kartoffelpuffer mit Apfelmus, Erbsensuppe, Senfeier, Rotkohl, Kartoffelklöße, Semmelknödel, Brezeln, Bauernbrot, Dampfnudeln, Apfelkuchen, Bienenstich, Schwarzwälder Kirschtorte, Rote Grütze, Käsekuchen, Pflaumenkuchen.
- **All major world cuisines, at least 2 recipes each:** Italian, French, Spanish, Portuguese, Greek, Turkish, Levantine/Middle Eastern, Persian, Moroccan/North African, Ethiopian, West African, Indian (north and south), Thai, Vietnamese, Chinese (at least two regions), Japanese, Korean, Indonesian/Malaysian, Mexican, Peruvian, US American, British, Nordic (incl. Finnish, e.g. Korvapuusti, Karjalanpiirakka), Polish/Eastern European, Austrian/Swiss, Caribbean.
- **Complexity:** about 40 % easy (under 30 min, few ingredients, one pot), 35 % medium, 25 % complex (several components, parallel work, long resting or marinating, e.g. Sauerbraten with a multi-day marinade, Schwarzwälder Kirschtorte, ramen with broth and toppings, mole, croissants or Laugengebäck, biryani). Set `difficulty` accordingly.
- **Categories:** every built-in category in every facet has at least 3 recipes; sweet and savory both well represented; breakfast, starters, mains, sides, desserts, snacks, drinks, sauces; at least 20 vegetarian and 10 vegan recipes.

**Feature coverage** (`pnpm collection:stats` prints these counts and fails CI if a target is missed; each at least 3 recipes unless noted):
- timers with ranges (`15-20 Min.`), active and passive steps, overnight or multi-day steps
- parallel steps with explicit dependencies and `can_hold_min`
- oven steps with temperature and mode (top/bottom, fan, grill), and at least 3 recipes given in °F origin units for conversion tests
- baking recipes with a pan size (round, rectangular, square) for pan scaling
- ingredient groups ("Teig", "Füllung", "Soße"), optional ingredients, ranges in quantities, pieces (eggs), spoons, pinch, "nach Geschmack"
- equipment usage that can collide in the multi-dish timeline (oven plus several burners)
- variants: at least 15 recipes ship with additional variants (vegan, vegetarian, gluten-free, lactose-free, without a specific ingredient), each variant with correct `diet_tags`
- translations: every recipe complete in German and English, plus at least 5 recipes with a third language (e.g. Finnish, Italian, Spanish) to exercise the language switch
- **menus** for the multi-dish timeline: at least 6 files in `collection/menus/<slug>.yaml` that combine recipes into one meal with a serving time (e.g. Rinderrouladen + Rotkohl + Kartoffelklöße; Curry + Reis + Raita; a Sunday brunch; a three-course dinner).

**Quality rules:**
- Traditional, well-known versions. No invented fusion dishes, no gimmicks.
- Realistic quantities, times and temperatures; ratios that work (dough hydration, cake batters, brine salt). Safe core temperatures for meat and poultry.
- Write every text yourself in natural German and natural English (no literal translation, idiomatic kitchen language in each). Same copy rules as the app (9.6): no em dashes, middle dots, arrows or ellipses; short steps.
- Do not copy or closely paraphrase recipes from books or websites, and do not attribute recipes to real chefs or brands.
- Metric canonical units in the files; the app converts for display.
- `origin: ai`, `authors: [{ name: "AI (<model>)" }]`, `license: CC-BY-4.0` on every generated file.

### 3.4 Recipes, variants, versions

```
Recipe            the dish ("Korvapuusti")
 ├─ id, library_id, created_by_user_id
 ├─ title_cache, original_language (BCP 47), cover_media_id?
 ├─ available_languages[]   (derived: original + complete translations)
 ├─ category_ids[]          (via RecipeCategory, 3.6)
 ├─ tags[]                  (free text, user-defined)
 ├─ origin                  (3.8)
 ├─ forked_from_recipe_id?, forked_from_version_id?
 ├─ default_variant_id
 └─ archived_at

RecipeVariant     a branch ("Original", "Vegan", "Without cardamom")
 ├─ id, recipe_id, name, description
 ├─ diet_tags[]            (vegan, vegetarian, gluten_free, lactose_free, nut_free, ...)
 ├─ excluded_ingredients[] (free text or catalog refs, e.g. cardamom)
 ├─ forked_from_version_id (null for the first variant)
 ├─ best_version_id        (user can pin; defaults to latest)
 └─ sort_order

RecipeVersion     immutable snapshot
 ├─ id, variant_id, parent_version_id, number (1, 2, 3 ... per variant)
 ├─ language, title, description, servings, yield_text
 ├─ difficulty: easy | medium | hard   (set by author; AI may propose)
 ├─ times: prep_min, active_min, passive_min, total_min (all optional)
 ├─ pan: { shape: round|rect|square|none, dims_cm }   (for baking scaling)
 ├─ ingredient_groups: [{ name?, items: IngredientLine[] }]
 ├─ steps: Step[]
 ├─ notes, source: { kind: manual|photo|url|text|ai_variant|ai_leftovers|collection, url?, media_ids?, attribution? }
 ├─ origin                  (3.8)
 ├─ change_summary          (structured diff vs. parent, generated deterministically)
 ├─ created_from_session_id (if created from a cook log)
 └─ created_by_user_id, created_at
```

`IngredientLine`: `id` (stable across versions so diffs are clean), `quantity` (number | range `{min,max}` | null), `unit` (canonical unit code or null), `ingredient_id` (catalog ref) + `display_name`, `preparation` ("finely chopped"), `optional` (bool), `note`.

`Step`: `id` (stable across versions), `text` (with inline tokens, see 5.4), `media_ids[]` (step photos, optional), `timers: [{ id, label, duration_sec | range, kind: passive|active }]`, `temperature?: { value, unit: C|F, oven_mode?: top_bottom|fan|grill }`, `depends_on_step_ids[]` (default: previous step), `can_hold_min` (how long the result can wait), `equipment[]` (oven, stovetop burner, ...).

### 3.5 Languages and translations

Every text a person types into a recipe has a language, so a recipe can exist in several languages and people only see recipes they can read.

- `Recipe.original_language` (BCP 47, e.g. `de`, `en`, `fi`): the language the recipe was written in. Chosen in the editor (default: the user's UI language; Kirja suggests a value by detecting the language of the typed text, the user confirms). Content languages are not limited to the two UI languages.
- `RecipeVersion.language` is the language of its own texts (always the recipe's original language).
- Translatable texts: recipe/version title, description, notes, yield text, ingredient group names, ingredient `display_name`, `preparation` and `note`, step `text` and timer labels, variant name and description, gallery captions, custom category names. Not translated: cook log notes, taster notes, shopping and pantry free text (personal, stay as typed, but carry the author's language for search).

```
RecipeTranslation   one version's texts in another language
 ├─ id, version_id, language
 ├─ title, description, notes, yield_text
 ├─ groups:      { <group_index>: name }
 ├─ ingredients: { <ingredient_line_id>: { display_name, preparation?, note? } }
 ├─ steps:       { <step_id>: { text, timer_labels: { <timer_id>: label } } }
 ├─ origin: user | ai | ai_edited    (shows the "KI" chip like recipes, 3.8)
 ├─ ai_model?, translated_from_language
 └─ created_by_user_id, created_at, updated_at

VariantTranslation  (variant_id, language, name, description, origin)
```

- Translations are keyed by the stable ingredient-line and step ids. When a new version is created, translations are carried over for every line and step whose source text did not change; changed or new lines are marked as missing. The recipe then shows "Übersetzung unvollständig" in that language and offers to translate the missing parts (by hand or with AI).
- Numbers, units and amounts are never part of a translation; they come from the version and are formatted per locale.
- **Content languages per user:** a setting "Rezeptsprachen" (ordered list, default: the UI language). The library shows only recipes available in one of these languages (original or complete translation); a toggle "Alle Sprachen" shows everything. A recipe is displayed in the first content language it has; a small language switch on the recipe page shows the other available languages and the original.
- Search covers all languages the user reads.
- Cooking in a translation works normally; deviations and new versions are always stored against the original version's ids, and the new version's text is written in the language the user edited in. If that is not the original language, Kirja asks once whether this becomes the new original language of the recipe or a translation update.
- The ingredient parser and duration detection use the language of the text being parsed.

### 3.6 Categories

Categories let you browse "all desserts" or "everything savory". A recipe can be in several categories (multi-select). Categories are grouped into facets:

| Facet | Built-in values (de / en) |
|---|---|
| `course` Gang | Frühstück / Breakfast, Vorspeise / Starter, Hauptgericht / Main, Beilage / Side, Nachtisch / Dessert, Snack / Snack, Getränk / Drink, Soße und Dip / Sauce and dip |
| `flavor` Geschmack | Herzhaft / Savory, Süß / Sweet |
| `type` Art | Backen / Baking, Suppe / Soup, Salat / Salad, Pasta / Pasta, Bowl / Bowl, Eintopf / Stew |
| `cuisine` Küche | Deutsch, Italienisch, Finnisch, Indisch, Asiatisch, Mexikanisch, Orientalisch, ... (extensible) |
| `occasion` Anlass | Alltag / Weeknight, Meal Prep, Gäste / Guests, Feiertag / Holiday |

```
Category
 ├─ id, facet (course|flavor|type|cuisine|occasion|custom)
 ├─ key (stable, e.g. "dessert"), names: { de, en }
 ├─ household_id?   (null = built-in; set = household's own category)
 ├─ sort_order, archived_at

RecipeCategory   (recipe_id, category_id)  join table
```

- Built-in categories are seeded by migration with stable keys and never deleted (only hidden per household). Households can add custom categories in any facet.
- Diet (vegan, vegetarian, gluten-free, ...) is not a category: it comes from variant `diet_tags` and is filterable the same way.
- On import and in AI-generated recipes, AI proposes categories as part of the draft; the user confirms. Without AI, a simple keyword heuristic proposes `flavor` and `course`.

### 3.7 Media and galleries

Several pictures per recipe, per step and per cook session.

```
Media
 ├─ id, owner_user_id, household_id
 ├─ kind: photo
 ├─ local_uri (client only), upload_state: pending|uploading|done|failed
 ├─ variants (sizes), width, height, blurhash, taken_at?
 └─ origin (3.8; "ai" is never used for photos, Kirja does not generate images)

RecipeMedia      gallery of a recipe
 ├─ recipe_id, media_id, sort_order
 ├─ role: gallery | source_scan   (source_scan = photographed cookbook pages)
 ├─ caption?, variant_id?, version_id?

SessionMedia     photos of one cook session
 ├─ session_id, media_id, sort_order, caption?
```

- Upload many at once (multi-select from library or several camera shots in a row), reorder by drag, choose the cover, delete. Limit per action configurable (default 20), each image max `MAX_UPLOAD_MB`.
- The recipe gallery shows its own pictures plus, in a second section, the photos from cook sessions (newest first). Any session photo can be promoted to the gallery or set as cover.
- Source scans from photo import are kept (role `source_scan`) so the original page can be checked later.

### 3.8 Provenance and AI labeling

Every recipe and every version records where it came from:

`origin`: `user` (written by a person in Kirja), `imported_url`, `imported_text`, `imported_photo` (extracted by AI from a photo, content is the original author's), `ai` (generated by AI, e.g. variant, leftover recipe, collection recipe), `ai_edited` (AI-generated, later edited by a person), `community` (human-written collection recipe).

Plus `ai_model?` (provider and model name) and `ai_task?` (create_variant, leftover_recipe, ...) for versions created by AI.

Rules:
- When a person edits an `ai` version, the new version gets `ai_edited`. The label never disappears silently.
- **UI label:** recipes and versions with `ai` or `ai_edited` show a small text chip "KI" (en: "AI") next to the title and in list rows, in muted ink on a light surface, same style as other chips. No icon, no sparkle, no color highlight. Tapping it shows one line: model and date ("KI, claude-sonnet-5-5, 14. Dez."). `ai_edited` shows "KI, bearbeitet".
- Collection recipes show their authors under the title ("Von Anna" or for AI the chip). Filters: "nur von Menschen", "KI ausblenden".
- Imported recipes keep their source URL/attribution visible in the recipe's source info.

### 3.9 Ingredient catalog (per household)

`Ingredient`: `id`, `household_id`, `names: { de, en, aliases[] }`, `aisle` (produce, dairy, bakery, ...; user-sortable per store), `density_g_per_ml?`, `piece_weight_g?`, `diet_flags` (contains_animal, dairy, egg, gluten, nuts, ...), `perishability` (low|medium|high), `default_unit`.

New ingredients get created on the fly when parsing; AI (if enabled) fills aisle, density, piece weight and diet flags in the background, all user-editable. Collection recipes reference a built-in base catalog that is copied into the household catalog when a recipe is forked.
**Duplicates**: with AI, the catalog can be searched for own ingredients that mean the same. Each pair is merged or kept apart by a person, and a merge can be taken back. The names of the merged one stay as other names, so recipes keep finding it. *(Added by the owner on 2026-12-25.)*

### 3.10 Cooking and logging

```
CookSession
 ├─ id, user_id, household_id, recipe_id, variant_id, version_id
 ├─ started_at, finished_at, active_seconds (measured in cook mode)
 ├─ servings
 ├─ deviations: Deviation[]
 ├─ rating_overall (1-5), rating_taste (1-5), effort (easy|ok|hard),
 │  result (failed|ok|great), cook_again (yes|maybe|no)
 ├─ notes                 (photos via SessionMedia)
 └─ resulting_version_id (if saved as new version)

Deviation          structured change vs. the version cooked
 ├─ kind: quantity_change | substitution | omission | addition | step_change | time_change | temperature_change | free_text
 ├─ target: ingredient_line_id | step_id | null
 ├─ from / to values (structured), note

TasterFeedback
 ├─ id, session_id, taster_id
 ├─ verdict: loved | liked | neutral | disliked
 └─ note

Taster
 ├─ id, household_id, name, linked_user_id?, preferences_text, diet_tags[], avoid_ingredients[]
```

### 3.11 Timers

`Timer`: `id`, `user_id`, `label`, `color_key` (by dish), `recipe_id?`, `step_id?`, `session_id?`, `duration_sec`, `range_max_sec?`, `state: running|paused|finished|dismissed`, `started_at`, `ends_at`, `remaining_sec_when_paused`. Timers are stored as **end timestamps**, never as ticking counters, so they survive app kills and sync to other devices.

### 3.12 Planning, shopping, pantry

- `MealPlanEntry`: `id`, `household_id`, `date`, `slot` (breakfast|lunch|dinner|snack|custom), `recipe_id`, `variant_id`, `version_id?` (null = always best), `servings`, `taster_ids[]`, `note`, `is_leftover_meal` (bool).
- `ShoppingList` (one active per household, plus optional named lists) and `ShoppingItem`: `ingredient_id?`, `text`, `quantity`, `unit` (exactly what the recipes need, never rounded), `bought_quantity?`, `bought_unit?` (what was actually bought, optional, entered when checking off), `sources: [{ meal_plan_entry_id | recipe_version_id, quantity }]`, `checked_by`, `checked_at`, `aisle`, `manual` (bool).
- `PantryItem`: `ingredient_id`, `quantity`, `unit`, `location` (fridge|freezer|pantry), `expires_on?`, `opened_on?`.
- `Store` (optional): name + custom aisle order.

### 3.13 Other

- `AiJob`: `id`, `user_id`, `kind`, `input_ref`, `state`, `result_ref`, `error_code`, `created_at`, `finished_at`. Results land as **drafts** (see 6.1).
- `Invite`, `Session` / refresh tokens, `HouseholdMember` (role: owner|member), `UserSettings` (locale, units, oven mode, theme, default library, ...).

---

## 4. Domain logic in `packages/core` (pure, tested)

Each item gets its own module and a thorough test suite.

1. **Ingredient line parser (de + en).** `"200 g Feta, zerbröselt"`, `"1–2 EL Olivenöl"`, `"½ Bund Petersilie"`, `"1 Prise Salz"`, `"Salz und Pfeffer nach Geschmack"`, `"2 cups flour, sifted"`, `"3 large eggs"`, `"1 Dose (400 g) Tomaten"`. Output: quantity/range, unit, name, preparation, optional, confidence. Handles unicode fractions, decimal commas, ranges with `-`, `–`, "bis", "to". Units: g, kg, ml, l, EL, TL, Msp., Prise, Bund, Zehe, Stück, Dose, Packung, Würfel, Becher, Scheibe, tbsp, tsp, cup, oz, lb, fl oz, pinch, clove, can, etc.
2. **Units and conversion.** Canonical units, metric/imperial display, per-ingredient conversions via density and piece weight, never convert where it makes no sense ("1 Prise" stays a pinch).
3. **Scaling.** By servings and by pan size (area ratio for round/rect/square). Smart rounding: eggs and pieces to sensible values with the exact value available on tap ("2 eggs (1.7)"), spoons to halves, grams to sensible steps, ranges scale both ends.
4. **Duration and temperature detection** in step text (de + en): "20 Minuten köcheln", "15–20 Min.", "1 Std.", "über Nacht", "bei 180 °C Umluft", "350°F". Produces tokens with positions. Oven mode conversion (fan ≈ top/bottom − 20 °C) with a visible note.
5. **Version diff.** Ingredient-level and step-level diff using stable line/step IDs (fallback fuzzy matching for imported recipes). Produces structured changes. In the UI a change is rendered visually, not as text with arrows: ingredient name, old value struck through, new value in bold (e.g. Feta ~~150 g~~ **200 g**). Plain-text exports may use "statt"/"instead of" ("200 g statt 150 g").
6. **Deviation -> version.** Apply a set of deviations to a version to produce the next version's content.
7. **Repeated-deviation detection.** Over the last N sessions of a variant, group deviations by target and direction; suggest when e.g. ≥2 of the last 3 or ≥3 of the last 5 sessions agree.
8. **Diet consistency check.** Compare variant diet tags and excluded ingredients with the catalog flags of its ingredients; return warnings.
9. **Shopping list aggregation.** Merge quantities across recipes, convert units, subtract pantry, keep sources. Never round to package sizes.
10. **Leftover calculation and leftover recipe ranking** (see 7.3).
11. **Backward scheduler** for the multi-dish timeline (see 5.6).
12. **Sync merge** (HLC comparison, per-row and per-field LWW).

---

## 5. Features in detail

### 5.1 Onboarding

1. Language (preselected from system).
2. Server address (native only) with connection test.
3. Sign in / register / redeem invite.
4. Short optional setup: household name, units (metric default), preferred oven mode, add tasters ("Who do you usually cook for?"). Skippable. It also asks for the text size and the simple view, for reminders, and, if the server has AI, whether this person wants to use it. *(Added by the owner on 2026-12-27.)*
5. Empty library with clear options: take photo of a recipe, paste a link, type it in. Optionally "Add example recipes" (seed data, see 11).

### 5.2 Library (home)

- The screen title is the **library switcher**: tap it to pick a library or "Alle" (all libraries at once). Collection recipes appear in "Alle" only if the user enables it; otherwise the collection is its own entry.
- **Categories** directly below the search: a horizontal row of category chips (Nachtisch, Herzhaft, Süß, Hauptgericht, Backen, ...), multi-select, combined with AND across facets and OR within a facet. A "Kategorien" entry opens a full browse view grouped by facet, each category with its recipe count.
- Manage libraries: create, rename, reorder, archive, move or copy recipes between libraries (also multi-select in the list).
- Search across titles, ingredients, notes, tags ("feta", "zimt"). Ingredient filter: "contains X", "without Y".
- Filters: categories, libraries, difficulty, language (defaults to the user's recipe languages, 3.5), origin ("KI ausblenden", "nur von Menschen"), tags, diet tags of variants (vegetarian and vegan are also told from the ingredients when all of them are known), total time, rating, "not cooked in a while", "never cooked", "liked by <taster>", "avoid what <taster> disliked".
- Sort: recently cooked, rating, name, recently added.
- A "Cook again" row of recent favorites; no statistics dashboard, no stat cards.
- Phone: single list with photo thumbnails. Tablet/desktop: list + detail side by side.
- **In season**: a filter for recipes whose fruit and vegetables have their season now, with months for Central Europe. Works without AI. *(Added by the owner on 2026-12-25.)*
- **Search in words**: with AI, a sentence of three words or more in the search field, such as "something quick with lentils, not spicy", can be turned into the normal filters. They stay visible and can be changed. *(Added by the owner on 2026-12-25.)*
- **Saved for later**: every person can mark recipes, also of the collection and of other libraries. A chip shows them. Only the person sees the marks. *(Added by the owner on 2026-12-26.)*
- **Sorting** also by time, price and calories of a serving. Recipes with too many unknown ingredients come last, and the list says how many. *(Added by the owner on 2026-12-26.)*
- **Several at once**: chosen recipes get categories, meals and tags together, or are moved, marked, copied, archived or deleted. *(Added by the owner on 2026-12-26.)*
- The search is emptied with one tap. A deleted recipe can be brought back with the undo bar. *(Added by the owner on 2026-12-26.)*
- **Typing errors**: when nothing matches a search, the list shows what is spelled alike and says so. *(Added by the owner on 2026-12-27.)*
- **Trash**: a page in the settings lists the recipes deleted in the last 30 days and brings them back with photos and versions. *(Added by the owner on 2026-12-27.)*

### 5.3 Recipe detail

- Photo gallery at the top: swipe through the recipe's pictures, small page dots, tap for full screen; cook-session photos follow after the gallery pictures. Cover first.
- Language: the recipe shows in the user's first content language it has; a small switch (e.g. "DE  EN  FI", plain letters, current one bold) changes the text language. "Übersetzen" adds a language, by hand (side by side with the original) or with AI.
- Under the title: one quiet line with time, difficulty and categories, the "KI" chip when applicable (3.8), and authors for collection recipes. Below it the languages by name when there are several. *(Corrected by the owner on 2026-12-27, was: categories as chips, the library name, languages as letters.)*
- **Last-time banner** with notes and the overall rating of the most recent cook, plus taster verdicts shown as name + thumbs icon (no sentence).
- Variant switcher (segmented control or chips) and version indicator: a small button "V5" with a star when it is the best version. Tap to open history.
- Servings stepper and pan size scaling (when the recipe has a pan).
- Ingredients with groups, checkboxes (mise en place), unit toggle.
- Steps with highlighted durations and temperatures (tappable).
- Tabs or sections: Recipe, Log (cook sessions timeline with photos), Versions (list + compare), Notes.
- Actions: **Cook**, Plan, Add to shopping list, Edit. Everything else is in a menu.
- What can be tapped is not underlined, except words that are explained. *(Added by the owner on 2026-12-27.)*
- Suggestion cards when relevant: repeated-deviation suggestion, diet consistency warning, "AI suggestions available".
- A photo opens on the whole screen and can be enlarged with two fingers, a double tap, the wheel or the keyboard. *(Added by the owner on 2026-12-26.)*
- **Scaling by an ingredient**: a tap on an amount asks how much of it there is, and all other amounts and the servings follow. *(Added by the owner on 2026-12-27.)*
- The screen stays on while a recipe or the shopping list is open, for an hour at most after the page was last opened. *(Added by the owner on 2026-12-27.)*

### 5.4 Recipe editor

- The buttons of a row show up only while it is edited or pointed at, on phones below the row. *(Added by the owner on 2026-12-27.)*
- Fast, paste-friendly. Ingredients: one line per ingredient in a text-like editor that parses live into structured rows (quantity, unit, ingredient, preparation) with the structure visible but not in the way. Low-confidence parses are underlined. Drag to reorder, groups ("For the dough").
- Steps: plain text editing; detected timers and temperatures get highlighted as tokens; user can add/remove a timer manually. Optional per-step settings: depends on, can hold for, equipment, active vs. passive.
- Ingredient references inside step text (e.g. "add the feta") are linked automatically when possible, so cook mode can show scaled amounts inline.
- Categories: multi-select picker grouped by facet, with search; create a custom category inline.
- Pictures: add several at once (camera, multiple selection from the photo library, drag and drop on web/iPad), reorder by drag, set cover, add a photo to a step.
- Library: choose or change the library.
- Language: picker for the original language, prefilled from the UI language and the detected language of the typed text. Translations are edited in a side-by-side view (original left, translation right, line by line); missing lines are marked.
- Difficulty: easy, medium, hard.
- Saving an edit creates a new version on the current variant, with an optional change note. Small fixes (typos) can be saved "as correction" which still creates a version but marks it minor and keeps the best-version pointer.
- **Gaps and mistakes**: with AI, a recipe can be checked for missing times, difficulty and categories, for ingredients no step uses and for mistakes. Every correction has a reason and is accepted one by one. Accepted ones become a new version. *(Added by the owner on 2026-12-25.)*

### 5.5 Cook mode

- The step has the screen to itself. Servings, an own timer, all steps at once and the end are in a menu, on large screens the step stands in the middle in larger type. *(Added by the owner on 2026-12-27.)*
- Full screen, screen stays awake, large type readable at arm's length.
- Starts with the **last-time notes** and a mise en place checklist (ingredients scaled to chosen servings).
- Every ingredient is on the page once, checked off where it stands, with what has to be done to it next to it. *(Added by the owner on 2026-12-27.)*
- Two views: step-by-step (swipe / large buttons / keyboard arrows) and full overview.
- **Reading aloud**: a button reads the step with its amounts, on request every new step by itself. It uses a voice of the device, never one that runs on a server. Works without AI. *(Added by the owner on 2026-12-27.)*
- **Kitchen words**: words such as "blanchieren" or "fold in" can be tapped in a step, also on the recipe page, and are explained in one or two sentences. A fixed list in German and English, without AI. *(Added by the owner on 2026-12-27.)*
- Inline scaled amounts in step text.
- Tap a duration and a named timer starts (label "Kartoffeln", time "20:00" as separate elements), color-coded per dish.
- During cooking, the user can adjust an amount, swap or skip an ingredient, or change a time with two taps. These become **pre-filled deviations** in the log.
- Measures active time.
- Finish -> log sheet (5.8).
- iPad landscape / desktop: ingredients left, steps right, timers bottom.
- Optional (Could): hands-free voice commands ("weiter", "Timer starten") if a reliable cross-platform approach exists; otherwise skip and note it.
- **A question while cooking**: with AI, one question about the current step, answered in at most three sentences. There is no conversation and the app shows no history. The server deletes the question after seven days, like every AI task. The question can be spoken: on the device where it can recognize speech, otherwise with the service of the browser or system after the person agreed once. Nothing else listens, there are no voice commands. *(Added by the owner on 2026-12-25.)*
- **On another device**: step, servings, check marks and changes go along to the other devices of the same person. The recipe page and the list of recipes offer to continue. A dish that nobody touched for a day starts anew. *(Added by the owner on 2026-12-27.)*

### 5.6 Multi-dish timeline (cook plan)

- Select several recipes (from library or a meal plan day), servings each, and a target time ("ready at 19:00") or "start now".
- Deterministic backward scheduler in `packages/core`:
  - Inputs per step: duration (range -> use max for safety, show min as "check"), active/passive, dependencies (DAG, default sequential), `can_hold_min`, equipment.
  - Constraint: number of cooks (default 1) limits concurrently running **active** steps; passive steps run in parallel without limit.
  - Equipment conflicts (e.g. two dishes needing the oven at different temperatures at the same time, more burners than available) produce warnings, not silent wrong plans. Number of burners and ovens is configurable in settings.
  - Steps without durations get a default estimate and are flagged; AI (if enabled) can fill missing durations and dependencies on demand.
- UI: a vertical timeline with a "now" line, readable on a phone; each entry is a row: time column, dish color dot, short step text; durations as icon + number (hand icon = active, hourglass = passive). Upcoming starts trigger local notifications. Starting an entry can auto-start its timer.
- The timeline can be adjusted (drag an item, change target time) and recalculates live.

### 5.7 Timers

- Unlimited parallel timers, each with label, dish color, link to recipe/step.
- Global **timer dock** visible on every screen while timers run (above the tab bar on phones; in the sidebar on tablet/desktop). Shows the next timer to finish prominently, the rest compact.
- Actions: pause, resume, +1 min, restart, dismiss.
- **Quick extend:** as soon as a timer has less than 60 seconds left, and while it is ringing or finished, it shows three equal buttons `+1`, `+2`, `+5` (minutes) in place of the single `+1 Min.` button. One tap extends the timer (a finished one restarts from the added time and stops ringing). Same on the lock screen notification / Live Activity where the platform allows actions, and in the web tab. Range timers (15-20 min) show a tick mark at the lower bound on their progress bar, give a soft alert there and the full alarm at the upper bound.
- Finished timers ring and vibrate until dismissed; selectable, pleasant sounds (bundled, royalty-free, documented source); respect silent mode settings where the platform allows, but timers in cook mode should be clearly audible.
- Survive app restart and reboot (end timestamps + scheduled local notifications).
- Sync across devices of the same user (start on phone, see on iPad); each device schedules its own local notification when it learns about a timer.
- Lock screen: Android ongoing notification with live countdown for running timers (foreground service if needed); iOS: local notifications always, Live Activity behind flag (2.5). Web: Notification API + sound + countdown in the browser tab title.
- Quick "manual timer" without recipe (numeric pad, recent durations).

### 5.8 Cook log

After cook mode (or manually via "I cooked this"):

- First only the overall rating, notes and photos. Day, servings, the other ratings and tasters open with "Mehr angeben". Changes made while cooking are always shown. *(Added by the owner on 2026-12-27.)*
- Date/time (defaults to now, editable for logging later), servings.
- Overall rating (1-5), taste (1-5), effort (easy/ok/hard), result (failed/ok/great), cook again (yes/maybe/no). All optional except none; keep it fast: one screen, sensible defaults, nothing mandatory.
- Notes (free text) and photos (camera or library, multiple).
- Deviations: pre-filled from cook mode, editable, plus free text.
- Tasters: pick who ate (household tasters, quick add new guest taster), verdict per taster (loved/liked/neutral/disliked) and optional note. Example: "Mom: disliked: too sweet".
- If there are deviations: **"Save as new version?"** with three options: new version of this variant, new variant (name it), don't save. Show the resulting diff before saving. If the session's rating is higher than the current best version's average, suggest marking the new version as best.

### 5.9 Variants

- "Create variant" from any version:
  - Manual: fork and edit.
  - AI: presets (vegan, vegetarian, gluten-free, lactose-free, nut-free, low-carb, lower fat, kid-friendly) + "without ingredient ..." (multi) + free text. Constraints can be combined ("vegan + without cardamom").
- AI returns a structured draft with a **reason per change** (e.g. butter replaced by vegan butter 1:1; egg wash replaced by plant milk with a little syrup; wheat flour replaced by a gluten-free blend plus psyllium, dough will be softer). In the UI each change is shown as old value struck through, new value next to it, reason in one short line. Review screen shows the diff with reasons; user accepts/rejects individual changes, then saves as a new variant.
- Diet tags of the new variant are set from the constraints and checked by the diet consistency check.
- Reference example to test with (also part of seed data): Finnish cinnamon buns (korvapuusti) -> "Vegan", "Gluten-free", "Without cardamom".

### 5.10 Improvement suggestions

- Non-AI: repeated-deviation detection (always on).
- AI (on demand, "Suggest improvements"): input is the current best version, the last N cook sessions with ratings, notes, deviations and taster feedback. Output: a short list of concrete, small changes, each with a reason that cites the logs ("You noted 'too dry' twice and increased the cream both times"). Never invent facts not present in the logs. Accepting a suggestion produces a draft version for review.

### 5.11 Import

- **Photo:** camera or library, multiple pages, crop/rotate. Upload (or queue when offline) -> AI job -> draft recipe. Review screen shows photo(s) and parsed recipe side by side (stacked on phones, swipe between), low-confidence fields highlighted, every field editable. A notification arrives when a queued import is ready.
- **Several recipes at once:** all photos are chosen in one go and each becomes a recipe of its own. Photos of the same recipe are joined with a button, up to 8 per recipe. All are read together and checked one by one. *(Added by the owner on 2026-12-26.)*
- A tap on a page shows it on the whole screen, where it can be turned and cropped. Cropping works with one finger: corners and sides can be taken anywhere near them, the middle moves the frame, and a chosen part can be adjusted later. *(Added by the owner on 2026-12-26.)*
- The frame for cropping starts at the edges of the page when they are found. This happens on the server and without AI. *(Added by the owner on 2026-12-26.)*
- **From other apps**: links, texts and photos can be shared to Kirja and are only filled in, never sent to AI by themselves. Pictures can be pasted. Several links are read one after the other. *(Added by the owner on 2026-12-26.)*
- **PDF files**: with AI, one or more PDF files are turned into pictures of their pages, which are then turned, cropped, joined and read like photos. The pages of one file are one recipe as long as they fit into it, and can be split with one tap. At most 24 pages of a file are read, and the app says when there are more. The file is not stored. *(Added by the owner on 2026-12-26.)*
- **Recipes one already has**: a new recipe with a similar title and similar ingredients, or from the same address, names the old one before it is saved. *(Added by the owner on 2026-12-26.)*
- **URL:** server fetches the page (SSRF-safe, see 8.4), first tries schema.org `Recipe` JSON-LD / microdata, falls back to AI extraction from page text. Keep source URL and attribution.
- **Text:** paste any recipe text -> parser + AI structure.
- **Kirja JSON export** files, and if cheap to implement, common formats (e.g. Mealie/Paprika/Tandoor exports). Non-essential importers are Could-tier.

### 5.12 Planner

- Week view (Mon-Sun, locale-aware first day), slots per day. Add recipes via search or drag (tablet/desktop), set servings and tasters.
- Warnings when a planned taster disliked the dish or it conflicts with a taster's avoid list / diet tags.
- "Generate shopping list" for a date range.
- **Leftover planning** (7.3): one central button in the week planner, "Plan a leftover meal", for any day and any meal. *(Corrected by the owner on 2026-12-22, was: only Sat and/or Sun, with a button on those days.)*
- Copy a past week, repeat a meal.
- Above the days are only the week and the button for the shopping list, the rest is in a menu. The days of this week that are over fold into one row. *(Added by the owner on 2026-12-27.)*
- Where a day is chosen, each day names what is planned together with its meal. *(Added by the owner on 2026-12-26.)*
- **Cost of the week**: the sum of the used ingredients of the week, with "from" when prices are missing. Works without AI. *(Added by the owner on 2026-12-25.)*
- **Calories of a day**: what one person gets with one serving of every dish of the day, for each person when they eat different dishes. A plain number without a goal, a limit or a judgement. Works without AI. *(Added by the owner on 2026-12-26.)*
- **Hint about nutrients**: on until a person turns it off, and only that person sees it. *(Corrected by the owner on 2026-12-27, was: off until a person turns it on.)* It looks at the planned dishes the person eats, three weeks back and six days ahead, and says when they bring little omega 3, fiber, iron or calcium for their calories. It needs ten days with dishes that are known well enough, names foods and recipes that fit the person, can be hidden for four weeks and says that it is no medical advice. Works without AI. *(Added by the owner on 2026-12-26.)*
- **Plan in a calendar**: every person can create a private link that shows the plan of the household in the calendar of a phone, with day, meal, dish, servings and note. It ends when the person ends it, leaves the household or is locked. *(Added by the owner on 2026-12-26.)*
- **The evening before**: the plan says what has to begin today for the dishes of tomorrow, because it soaks, rises or rests for longer than the day allows, or lies only in the freezer. A device also reminds of it at a chosen time, 18:30 unless changed. Works without AI. *(Added by the owner on 2026-12-26, on by default since 2026-12-27.)*
- **Wishes**: in a household with several people everyone can wish for a dish. Wishes stand on top with names when a dish is chosen for the plan, until it is planned or cooked. *(Added by the owner on 2026-12-27.)*
- **Share the week**: all dishes of the week as text, or on one page for the fridge from a browser. *(Added by the owner on 2026-12-27.)*

### 5.13 Shopping list

- Shared live within the household, works offline, per-field merge so simultaneous check-offs never get lost.
- Grouped by aisle in a user-defined order (optionally per store). Items show the exact merged quantity and on tap the source recipes. **No rounding to packages, no package suggestions.** Checking off an item optionally opens a small field "gekauft" prefilled with the needed amount; changing it records what was really bought (used for leftovers).
- Pantry is subtracted automatically (toggle per item).
- Manual items with the same parser ("2 Zitronen").
- Checking an item off optionally adds it to the pantry (default on).
- Large touch targets; checked items move to a collapsed "done" section.
- **Send the list**: what is still to buy as text through the share dialog or the clipboard, or on paper from a browser. *(Added by the owner on 2026-12-26.)*
- **Note on an item**: a few words such as "lactose-free", also typed after a comma. They stand below the name. *(Added by the owner on 2026-12-27.)*
- **The way through the store**: when things are checked off in another order than that of the list on two trips, the page offers to sort the aisles that way. Nothing changes by itself. *(Added by the owner on 2026-12-27.)*

### 5.14 Pantry

- Items with quantity, location, optional expiry/opened date. Quick add with parser.
- Fridge, freezer and cupboard stand next to each other where there is room. *(Added by the owner on 2026-12-27.)*
- What should be used up soon is a list that starts with the time that is left. *(Added by the owner on 2026-12-27.)*
- After a cook session: "Deduct used ingredients from pantry?" (shows list, one tap).
- **"What can I cook?"**: ranks own recipes by how much of the needed ingredients are available and how many perishable items they use; then (if AI enabled) offers to draft a new recipe from what is there.
- Expiring soon hints (high perishability, near expiry) feed into the leftover ranking.
- **Photos of the pantry**: with AI, photos of the fridge, freezer or cupboard become a list to check. Every product also gets its energy per 100 g or 100 ml, read from the label where it is visible and marked as an estimate otherwise. *(Added by the owner on 2026-12-25.)*
- **Receipts**: with AI, photos of a receipt become a list of products with amount, price and place. What was just checked off the shopping list is recognized and not added twice. The photos are deleted after the check. *(Added by the owner on 2026-12-25.)*
- **Staples**: ingredients that should always be at home, with an amount from which more is bought. When one runs low it goes on the shopping list by itself, once. Removing it from the list counts until the next time. Works without AI. *(Added by the owner on 2026-12-25.)*
- **A look through the pantry**: entries that are probably gone or spoiled are shown one after the other to be kept or removed, with undo. Works without AI. *(Added by the owner on 2026-12-25.)*
- **Reminder before something expires**: off until a device turns it on, at a chosen time, two days before and on the last day. Calculated on the device. *(Added by the owner on 2026-12-26.)*
- **How long things keep**: whatever goes into the pantry without a date gets the one that can be expected for its kind and place. It is always marked as an estimate, changes with the place and with opening, and gives way to any date a person enters. Long-lasting things get none. Works without AI. *(Added by the owner on 2026-12-26.)*
- **Dates from photos**: with AI, photos of groceries and of the pantry bring the best before dates printed on the packages, to be checked before anything is saved. Groceries that were just checked off the shopping list are recognized and only get their date. *(Added by the owner on 2026-12-26.)*
- **Barcodes**: a package is scanned in the browser, photographed in the apps or its number typed in. Open Food Facts gives name, amount and energy, asked by the server with nothing but the number, and the admin can turn that off. The household remembers every package it has entered, also without a connection and for products nobody else knows. Works without AI. *(Added by the owner on 2026-12-26.)*

### 5.14a Feedback of AI features

- A button that starts an AI task never only turns grey. It shows that the task runs, then what came of it, or why it failed with a way to try again. After 15 seconds it says that it takes longer and can be cancelled. *(Added by the owner on 2026-12-26.)*

### 5.15 Nutrition

- Per-serving estimate (kcal, protein, carbs, fat, fiber) per recipe version, computed by AI from the ingredient list and cached on the version; recomputed when a new version is created. Always labeled as an estimate; user can override values.
- Shown compactly in recipe detail; scales with servings. No goals, streaks or diet coaching.
- **Price and energy from the ingredients**: the catalog entry of an ingredient holds what was last paid for which amount and its energy, from receipts, photos or typed in by hand (works without AI). A recipe shows the price per serving and in total and the energy per serving, a planned meal its price. Only the used amounts count, not whole packages. Often not everything is known: then the sum says "from", names the missing ingredients and offers to fill them in. *(Added by the owner on 2026-12-25.)*
- **Currency**: every person chooses a currency in the settings. It is preselected for new prices, and sums are shown in it. A price keeps the currency it was paid in and is converted with the daily rates of the European Central Bank, which only the server asks for. Without a rate the price is named as missing. *(Added by the owner on 2026-12-26.)*
- **Typical energy**: the built-in ingredients bring a typical energy per 100 g or 100 ml, so that recipes show an estimate without AI and without typing. It is always marked as an estimate and only counts while the household has no value of its own. Fat for frying counts only as far as it is eaten. *(Added by the owner on 2026-12-25.)*
- **Photos of a food**: with AI, one or more photos of a package fill in energy, protein, fat, carbohydrates and the amount of a package. The person checks them before saving. *(Added by the owner on 2026-12-25.)*
- **Missing energy**: with AI, own ingredients without energy get an estimate in the background, always marked as such. *(Added by the owner on 2026-12-25.)*

### 5.16 Settings

Language (system/de/en), recipe languages (ordered list of content languages, see 3.5), units (metric/imperial), currency, preferred oven mode, theme (system/light/dark), number of burners/ovens and cooks, timer sound, household management (members, invites, roles), tasters, stores and aisle order, AI features on/off as a whole and per group, such as importing recipes or the pantry from photos (only shown if the server has AI, also a step of the first setup), data export/import, server address (native), account (change password, sign out everywhere, delete account).

- **Explanations on first use**: a page explains itself when it is opened for the first time, in short steps, never the whole app at once. Everything except the part being explained is darkened. A step whose part is not on the page, or that needs AI while the server has none, waits and is shown once it is there. Steps can be skipped, what was read is remembered per person on all devices. Keyboard, screen readers and reduced motion are supported. *(Added by the owner on 2026-12-26.)*
- **Order**: the settings are a list of topics (person, display, cooking, reminders, household, ingredients, connection, export and import, for admins accounts and server, help). Each topic has its own page, and its row says what is inside and whether something needs attention. The server page is built the same way. On wide screens the list stays next to the open page. *(Added by the owner on 2026-12-27.)*
- **AI is marked and can be turned off**: settings that use AI carry a small "KI" tag. One page says what AI is used for and turns it off for a person, on all their devices. The server then refuses AI tasks of this person. *(Added by the owner on 2026-12-27.)*
- **Color**: the accent can be red, green, teal, blue, violet or brown, for one device. Warnings and removing stay red. *(Added by the owner on 2026-12-27.)*
- **Easier to read and use**, each a switch for one device: large and very large type with names below the icons, stronger contrast, more time without swiping (undo stays until it is closed, everything that needs a swipe or a drag gets a button), and the simple view. *(Added by the owner on 2026-12-27.)*
- **Simple view**: the app opens on today with the planned dishes in large, below them recipes and shopping. The recipe keeps cooking, ingredients and steps. Versions, variants, prices, filters and tours are hidden, nothing is deleted. *(Added by the owner on 2026-12-27.)*
- **Help on demand**: settings that do not explain themselves have a question mark next to their name. It shows a short text in place, works with the keyboard and tells screen readers what it is about. *(Added by the owner on 2026-12-27.)*
- **Help**: a page in the settings to turn the explanations off, see them again, and find answers to common questions. *(Added by the owner on 2026-12-26.)*
- **Maintenance for admins**: the server page shows free space, size, recent problems without contents, and the last backup, says when something needs attention, tests the connection to the AI model without sending recipes, and gives the commands to copy. Kirja never runs them itself. *(Added by the owner on 2026-12-26.)*
- **AI usage and limits**: admins see the tokens of a month by task, person and model, never what was asked. The cost is estimated from prices they enter. They can set a monthly limit for each person and one for the whole server, in money or tokens. When it is reached no new AI task starts, and the person is told which limit it was. *(Added by the owner on 2026-12-26.)*
- **Backups that are checked and copied**: every backup of the night is restored into a separate database for a test, and can be copied to a second place. Old backups are only removed after a good one. *(Added by the owner on 2026-12-26.)*
- **Messages to admins**: a failed or missing backup, little space, AI that does not answer and an AI limit of which 80 percent are used are reported once through ntfy, Gotify, Discord or Slack, and shown in the app. Messages contain no recipes and no names of people. *(Added by the owner on 2026-12-26.)*
- **Monthly report**: a short page with the backups, problems, free space and AI use of a month. It is a list, not a dashboard. *(Added by the owner on 2026-12-26.)*
- **About Kirja**: the help page names the creator, hydniz, and links to the code at github.com/hydniz/kirja. *(Added by the owner on 2026-12-26.)*

### 5.17 Export, sharing, printing

- Full export: JSON (all data) + media as a zip. Import of that format.
- Per recipe: Markdown export, print-friendly layout on web, share as text. A second layout prints in large type with ingredients and steps on separate pages. *(Added by the owner on 2026-12-27.)*
- Read-only public link for one variant of a recipe, off by default, can be ended at any time. *(Was optional, chosen by the owner on 2026-12-25.)* The page is made by the server, needs no account and no JavaScript, always shows the best version, and leaves out cook logs, ratings, tasters, names of people and photographed book pages.

---

## 6. AI integration

### 6.1 Principles

- All AI calls happen **on the server**. API keys never reach a client.
- Provider abstraction with implementations: `anthropic`, `openai`, `openai-compatible` (covers Ollama, OpenRouter, LM Studio, etc. via base URL). Selected by env:
  ```
  AI_PROVIDER=anthropic            # anthropic | openai | openai-compatible | none
  AI_API_KEY=
  AI_BASE_URL=                     # for openai-compatible
  AI_MODEL=claude-sonnet-5-5       # vision-capable model for imports, variants, suggestions
  AI_MODEL_FAST=claude-haiku-5-5   # cheap model for catalog enrichment, nutrition
  AI_MAX_REQUESTS_PER_USER_PER_DAY=100
  ```
  Model names are just defaults in `.env.example`; everything is configurable.
- `AI_PROVIDER=none` must yield a fully working app with all AI entry points hidden.
- **Every AI output lands as a draft** the user reviews. AI never silently overwrites user content.
- Structured output: every AI task has a zod schema in `packages/contracts`; request JSON output (tool/function calling or JSON mode depending on provider), validate, retry once with the validation error, then fail with a clean error code.
- Prompts live in `apps/server/src/ai/prompts/`, versioned, in English, instructing the model to answer in the recipe's language. Keep them short and specific. Unit-test prompt builders; integration tests use recorded fixtures, never live calls in CI.
- Long tasks run as jobs (pg-boss) with status polling or server-sent events; clients show progress and can leave the screen.
- Cost guardrails: per-user daily limit, image downscaling before sending (max ~2000 px long side), caching of identical requests (nutrition per version hash).

### 6.2 AI tasks

| Task | Input | Output |
|---|---|---|
| `import_photo` | 1-n images | recipe draft + per-field confidence |
| `import_url_fallback` | cleaned page text | recipe draft |
| `import_text` | pasted text | recipe draft |
| `create_variant` | version + constraints | changed version + per-change reasons |
| `suggest_improvements` | best version + recent sessions | list of changes with log-based reasons |
| `estimate_nutrition` | ingredient list + servings | per-serving macros + assumptions |
| `enrich_ingredient` | ingredient name + locale | aisle, density, piece weight, diet flags, perishability |
| `infer_step_structure` | steps | durations, active/passive, dependencies, equipment |
| `leftover_recipe` | leftovers + constraints + tasters | recipe draft |
| `substitution` | ingredient + context | 2-4 quick substitutes with ratios (for cook mode "I don't have this") |
| `translate_recipe` | version (or only its missing lines) + target language | `RecipeTranslation` draft with origin `ai` |
| `food_photo` | 1-n photos of one food | energy, nutrients and package size, from the label or estimated |
| `find_duplicates` | names of the ingredients | pairs that mean the same |
| `tidy_recipe` | recipe, times, difficulty, categories | corrections and missing fields, each with a reason |
| `search_words` | words from the search field, categories | filters of the recipe list |
| `cooking_question` | recipe, step, servings, question | answer in at most three sentences |

The last five were added by the owner on 2026-12-25.

### 6.3 How AI looks in the UI

- AI features are named by what they do: "Rezept aus Foto", "Vegane Variante erstellen", "Verbesserungen vorschlagen". No "AI-powered" badges, **no sparkle icons**, no magic wands, no glowing effects.
- AI-generated content carries a small, neutral "Entwurf / Draft" label until reviewed. After saving, AI-generated recipes and versions keep the permanent "KI" chip described in 3.8. No explanation in the main view; model and date only on tap.

---

## 7. Planning algorithms

### 7.1 Shopping aggregation
Scale every planned recipe to its servings -> convert to canonical base unit per ingredient (g, ml, piece) -> sum -> subtract pantry -> output items with exact quantities, displayed in a sensible unit (e.g. 1,2 kg instead of 1200 g) and their sources. **Kirja never rounds shopping amounts to package sizes** and does not store package sizes.

### 7.2 What was bought
When an item is checked off, the user may enter the amount actually bought (default: the needed amount). Bought amounts go into the pantry if "Gekauftes in den Vorrat" is on. Nothing is guessed: if no bought amount differs from the needed amount and the pantry is empty, there are no leftovers.

### 7.3 Leftovers and the leftover meal
1. `leftover = bought (as entered, 7.2) + pantry_before - needed` per ingredient, for the planned range. Pantry items with high perishability or a near expiry count more.
2. Score each recipe variant in the library: weighted coverage of leftovers (weight by perishability and expiry), minus penalty per extra ingredient that would need buying, filtered by tasters' avoid lists, diet tags and "disliked" history.
3. Show the top 5. Per recipe: the leftovers it uses as small chips (amount + ingredient) and the extra items to buy, or nothing if none. No explanatory sentence.
4. Choosing one adds it to the chosen day and meal *(corrected by the owner on 2026-12-22, was: Sat/Sun)* with `is_leftover_meal = true` and updates the shopping list.
5. If nothing fits well and AI is enabled: "Create a recipe from these leftovers" -> `leftover_recipe` draft.

---

## 8. Server and API

### 8.1 API

- REST under `/api`, OpenAPI document at `/api/openapi.json` generated from zod. Version header `X-Kirja-Api`.
- Routes (non-exhaustive): `GET /api/health`, `GET /api/meta`, `POST /api/auth/register|login|refresh|logout`, `POST /api/invites`, `POST /api/invites/redeem`, `GET /api/sync/pull`, `POST /api/sync/push`, `POST /api/media` (multipart), `GET /api/media/:id/:variant`, `POST /api/ai/jobs`, `GET /api/ai/jobs/:id`, `GET /api/export`, `POST /api/import`, admin routes for users/settings.
- Errors as `{ code, message, details? }` with stable codes; clients translate codes, never show raw server messages.

- **Public API** under `/api/v1` for other programs, read-only for now and built so that writing can follow. Everyone creates keys in the settings and chooses for each one what it may read: kinds of data, households, libraries, until when and from which IP addresses. Keys can be changed, paused, replaced and deleted, are shown once and stored as a hash. A key never reads more than its owner sees. Documentation in German and English at `/api/docs` and in `docs/API.md` and `docs/API.de.md`, with examples and an OpenAPI file, all from the same descriptions as the routes. *(Added by the owner on 2027-01-01.)*

### 8.2 Auth

- Email + password, argon2id. Short-lived access token + rotating refresh token. Native: tokens in `expo-secure-store`. Web: httpOnly, Secure, SameSite cookies.
- Sessions list with "sign out everywhere". It also removes the data from the other devices, including changes that were not sent yet, as soon as they reach the server. *(Added by the owner on 2026-12-26.)*
- An expired session does not sign anyone out. Every page says so and offers to sign in, the data and unsent changes stay on the device. *(Added by the owner on 2026-12-26.)*
- **Forgotten password**: an admin hands out a link that is valid once and for one day. When no admin can sign in, `./kirja.sh password` creates one on the machine. Choosing a new password ends all sessions. *(Added by the owner on 2026-12-26.)*
- **Accounts without a password**: the code for such an account (1.3) is valid once and for one day and stored as a hash. It is used by a tap, not by opening the page. Only the person who set the account up can make another code, while they own the household, and can sign out all devices with it. This ends as soon as the person chooses an e-mail address and a password. *(Added by the owner on 2026-12-27.)*
- Optional (Could): OIDC login for self-hosters with an identity provider (Authentik, Keycloak), configured via env.

### 8.3 Media

- Stored on a volume (`/data/media`) behind a storage interface (S3 adapter is Could-tier). Images are re-encoded with sharp, EXIF stripped, size-limited (`MAX_UPLOAD_MB`), type-checked by magic bytes.
- Media URLs require auth (signed short-lived URLs or cookie/token auth); cache headers set.

### 8.4 Security

**Level: solid and pragmatic.** Kirja is a self-hosted app for a few households that may well be reachable from the public internet. Secure it properly against the realistic threats (credential stuffing, broken access control, SSRF, malicious uploads, leaked secrets, outdated dependencies), but do not over-engineer. Write a short `SECURITY.md` (threat model in a few sentences, what is protected, how to report issues).

Do:
- Passwords: argon2id, minimum length 10, check against a small bundled list of very common passwords. No other composition rules.
- Login protection: rate limiting per IP and per account with increasing delay after failed attempts; generic error messages ("E-Mail oder Passwort falsch").
- Tokens: short-lived access token (~15 min), rotating refresh token with reuse detection (reuse revokes the whole session family), sessions revocable, "sign out everywhere".
- Web: httpOnly, Secure, SameSite=Lax cookies plus CSRF protection for state-changing requests (Origin/Referer check or double-submit token).
- Server refuses to start with missing or weak secrets (e.g. `AUTH_SECRET` shorter than 32 bytes or still the example value).
- Authorization in one policy module, used by every route, sync and media; tested so that a user never sees or changes another household's data.
- Strict input validation everywhere via zod; parameterized queries only (Drizzle).
- Uploads: size limit, type check by magic bytes, re-encode images with sharp (this also drops EXIF/GPS and neutralizes malformed files), random file names, never serve user files with a guessable path or as HTML.
- URL import: SSRF protection (resolve DNS and block private, loopback, link-local and cloud-metadata ranges, also after redirects; limit redirects, size and time; http/https only).
- Rate limiting on AI endpoints and per-user AI quota.
- Security headers on the web build (CSP suitable for the app, `X-Content-Type-Options`, `Referrer-Policy`, frame-ancestors none, plus COOP/COEP if required by SQLite on web).
- Invites: random, single-use or limited-use, expiring (default 7 days).
- Logs: no passwords, tokens, API keys or recipe content; log auth events (login, failed login, invite redeemed) without sensitive data.
- Docker: non-root user, minimal base image, Postgres not published to a host port by default, secrets only via env / `.env`.
- Supply chain: lockfile committed, `pnpm audit` (high/critical) in CI, Dependabot or Renovate config, pinned GitHub Actions versions.
- Native: tokens only in `expo-secure-store`; no secrets in the app bundle; AI keys stay on the server.
- HTTPS is expected via the reverse proxy; the app warns in onboarding when a server address uses plain `http://` outside localhost/private ranges.

Optional extras (only after asking, see the end of section 12): TOTP two-factor login, passkeys, OIDC.

Do not: build end-to-end encryption, custom cryptography, a role system beyond admin / household owner / member, certificate pinning (self-hosters use varying certificates), or a WAF. Mention these consciously in `SECURITY.md` as out of scope.

### 8.5 Docker

- Multi-stage `docker/Dockerfile`: build web export + server, final image small, runs as non-root, `HEALTHCHECK`.
- `docker-compose.yml`: `app` + `postgres` (named volumes for db and media), `.env` file, restart policy, healthchecks, migrations run automatically on start.
- The app container serves the static web build and the API on one port (default 3000).
- `docs/SELF_HOSTING.md`: quick start (copy `.env.example`, set secrets, `docker compose up -d`), reverse proxy examples, running only over a VPN, backups (`pg_dump` + media volume, and the built-in export), upgrades.
- Installing has to be easy: one command (`install.sh` for Mac and Linux, `install.ps1` for Windows, both offer to install what is missing), a setup with few questions (`setup.sh`), everyday commands (`kirja.sh` for start, stop, logs, backup, nightly backups, restore, update), Docker and Podman, optional https with an own certificate, and guides in German and English (`docs/INSTALL.md`, `docs/INSTALL.de.md`). *(Added by the owner on 2026-12-26.)*
- GitHub Actions: `ci.yml` (install, lint, typecheck, test, web export, docker build, secret scan) and `docker-publish.yml` (build and push to GHCR on tags; uses only `GITHUB_TOKEN`, no personal values).

---

## 9. Design: modern, calm, warm, and not AI-looking

The owner strongly dislikes apps and websites that look AI-generated. Treat this section as a hard requirement with the same weight as functionality. The goal: an app that looks like a small, opinionated team designed it with care. Quiet, warm, photo-led, typographic.

### 9.0 Design reference

There is a design draft with these screens: library with library switcher and category chips, recipe detail with gallery, cook mode with timer dock, cook log, multi-dish timeline, Kirja collection with "KI" chips and author credits, library picker sheet (phone) and cook mode in iPad landscape. If `docs/design/` contains exported images of it, treat them as the visual reference for layout, spacing, typography and tone, and match them closely. The tokens below are the same as in the draft. Where the draft and this text disagree, the draft wins for visuals, this text for behavior.

### 9.1 Character

- **Warm and calm.** Off-white paper-like background, warm near-black ink, one muted accent. Food photos provide the color; the interface stays out of the way.
- **Typography carries the hierarchy**, not boxes, shadows or color.
- **Density with breathing room.** Recipes are information; show them clearly, not stretched into giant cards with little content.

### 9.2 Tokens (starting point; refine, but keep the character)

Light:
```
bg            #F7F3EC   warm paper
surface       #FFFDF9   raised surfaces (sheets, inputs)
ink           #1F1B16   primary text
ink-muted     #6B6258   secondary text
line          #E4DCCF   hairlines, dividers
accent        #B5462E   tomato red, used sparingly
accent-ink    #FFFFFF
positive      #4F6B3A   muted herb green (finished timer, success)
warning       #A86B12   ochre
```
Dark (warm, never blue-gray, never pure black):
```
bg            #161311
surface       #1E1A17
ink           #EFE8DE
ink-muted     #A39889
line          #2E2823
accent        #D9694F
positive      #8DA872
warning       #D9A441
```
- Contrast WCAG AA at minimum for all text, with every accent; verify with a script.
- **One accent button per page or sheet**, the most important one. All others are light. Black marks what is chosen in a group. *(Added by the owner on 2026-12-27.)*
- **Small filled boxes are only for choosing.** Things that open a page or a form are rows, and things that are only read are text. Several things that are all chosen at first are rows with a check box. *(Added by the owner on 2026-12-27.)*
- **Space separates the rows of a list, not lines.** Lines stay between days, around cards and above fixed bars, and return with stronger contrast. *(Added by the owner on 2026-12-27.)*
- Spacing on a 4-pt scale. Radii small and consistent: 6 px (controls), 10 px (sheets, images). Not everything rounded.
- Elevation: prefer hairlines (`line`) and background shifts over shadows. At most one subtle shadow level for floating elements (timer dock, sheets).

### 9.3 Typography

- **Headings and recipe titles:** a serif with character and good optical sizes, e.g. *Newsreader* or *Literata* (OFL, bundled).
- **UI and body:** *Atkinson Hyperlegible Next* (OFL), chosen deliberately for legibility at arm's length in a kitchen.
- Tabular figures for all quantities and timers. Timer digits large and calm.
- Do not use Inter, and avoid other default "startup" fonts. Bundle fonts with `expo-font`, never load from a CDN.
- A clear type scale (e.g. 13 / 15 / 17 / 20 / 24 / 32 / 40) with line heights tuned per size; respect the OS text size setting.
- Each device can also choose large or very large type. Texts, icons and buttons grow together, titles half as much, and the layout wraps instead of cutting off. *(Added by the owner on 2026-12-27.)*

### 9.4 Icons, imagery, motion

- One consistent line icon set (e.g. Phosphor, regular weight), 1.5 px optical stroke, used sparingly. Text labels next to icons for primary actions.
- Real photos are the hero. Empty or missing photos: a quiet typographic placeholder (the dish's initial letter on a tinted paper background), never stock illustrations, blobs or 3D renders.
- Motion: short (150-220 ms), ease-out, purposeful (sheet in, item check, timer finish). Respect "reduce motion". No bounces, confetti, parallax or shimmering skeletons on every load.

### 9.5 Explicitly banned (typical AI-generated looks)

- Gradients of any kind in UI chrome, especially purple/blue/teal; gradient text.
- Glassmorphism, frosted blur panels, glowing borders, neon shadows.
- Sparkle/✨/magic-wand icons, "AI-powered" badges, robot imagery.
- Emoji used as icons or decoration in the UI, in README headings, or in commit messages.
- Dashboard stat cards (recipe counts, "cooked this week", streaks).
- Cards inside cards; every element in a rounded box with drop shadow.
- Uniform huge border radii (16-24 px) on everything; pill badges everywhere.
- Centered landing-page hero with big headline + subheadline + two buttons; 3-column feature grids with icons.
- Gray text on gray background, low-contrast "elegant" text.
- Generic marketing copy ("Unlock your culinary journey", "Elevate your cooking", "Seamlessly"), exclamation marks, "Welcome back! 👋".
- Default component-library look (Material, generic shadcn clones). Build own components in `src/ui` on the tokens.
- Overuse of toasts and modals; use inline feedback and sheets.

### 9.6 Copy, characters and saying less

AI-generated interfaces give themselves away through typography and through explaining too much. Kirja does neither. This applies to every user-facing string (both locale files), notifications, the README and the docs.

**Characters that never appear in UI text:**

| Do not use | Use instead |
|---|---|
| Em dash `—` and en dash `–` as separators | Layout: line break, spacing, a second element |
| En dash in ranges (`15–20 Min.`) | Hyphen `15-20 Min.` or "15 bis 20 Min." |
| Middle dot `·` between metadata | Separate elements with a gap (`display: flex; gap: 14px`) or an icon |
| Arrows `→ ← ⇒` for changes or flows | Old value struck through, new value bold next to it |
| Ellipsis `…` in labels, buttons, placeholders | Nothing. Placeholders are one word ("Suchen") |
| Emoji, ✓ ✗ ★ as text characters | Real icons (SVG) with an accessible label |
| Exclamation marks | Full stop or nothing |
| Typographic quotes around UI words | No quotes; emphasis through weight or layout |

The parser still has to understand these characters in imported recipe text; the rule is about what Kirja displays.

**Say less:**
- A label is one or two words. A button is a verb ("Kochen", "Speichern", "Übernehmen"). No "Weiter zu Schritt 5" when "Weiter" plus the visible step number says it.
- No subtitles that repeat what is visible. No helper text under inputs unless there is an error.
- Numbers instead of sentences: "1:52 Std." next to struck-through "1:30" instead of "Du hast 1 Std. 52 Min. gebraucht, das Rezept sagt 90 Min.".
- Icons where they are unambiguous (clock, thumbs, heart, pause, plus), always with `accessibilityLabel`.
- Suggestions are compact: "Butter ~~75 g~~ **100 g**", one small line "3 von 4 Mal so gekocht", one button "Übernehmen", one close icon. No question sentence.
- If a screen needs a paragraph to be understood, redesign the screen instead of adding text.
- Notes written by the user are shown as written; everything Kirja writes itself follows these rules.

**Examples:**

| Too much | Kirja |
|---|---|
| "Teig gehen lassen · prüfen ab 45 Min." | Label "Teig", time "38:12", thin progress bar with a tick mark at 45 min |
| "90 Min. · 3 Varianten · vor 5 Tagen" | Three spans with spacing: "90 Min." "3 Varianten" "vor 5 Tagen" |
| "Abweichungen als neue Version speichern?" | Checkbox "Als Version 6 speichern" |
| "18:40–18:52 sind beide Herdplatten belegt. Raita kann auch früher fertig sein." | Warning icon, "Beide Platten belegt", "18:40 bis 18:52" |
| "Wer hat mitgegessen?" + verdict words | "Mitgegessen", name + three icon buttons (heart, thumbs up, thumbs down) |

**Tone:**
- German uses informal "du", English is equally plain.
- Empty states: one line saying what to do. "Noch keine Rezepte. Fotografier eins oder füg einen Link ein." / "No recipes yet. Take a photo of one or paste a link."
- Errors: what happened and what happens now, short. "Offline. Änderungen werden später synchronisiert."
- Numbers and units localized (German: "0,5 l", "1½ TL", "180 °C").

**Enforced by a check:** add `scripts/check-copy.ts`, run in `pnpm lint` and CI. It fails if any locale string contains `— – · → ← ⇒ …`, emoji or `!`, and warns for button/label keys longer than 24 characters. The README and docs are checked for the same characters.

### 9.7 Layout by form factor

- **Phone:** bottom tab bar with four tabs: Rezepte, Plan, Einkauf, Vorrat. Settings via the profile/household button in the Rezepte header. Timer dock floats above the tab bar when timers run. Primary action per screen in a fixed, thumb-reachable position.
- **Tablet (iPad) and desktop web:** sidebar navigation, two-pane layouts (list + detail), cook mode with ingredients and steps side by side, timer dock in the sidebar. Support hardware keyboard shortcuts on iPad and web (`/` search, `n` new recipe, arrows / space in cook mode, `t` new timer).
- Web: max content widths for readability, real links/URLs for recipes (deep linking), browser back works, print stylesheet for recipes.
- Make the web build installable (manifest, icons) and, if feasible with reasonable effort, offline-capable via a service worker (Should-tier).

### 9.8 App icon and name

- Name: **Kirja**. Wordmark set in the heading serif, lowercase or title case, no gradients.
- App icon: simple, flat, warm: e.g. an abstract open book / recipe card shape in ink on the paper color with a small accent mark. Generate as SVG, export required sizes. No 3D, no gloss.

### 9.9 Visual QA (mandatory)

At the end of every milestone that touches UI:

1. Build the web export and run Playwright to capture screenshots of all key screens at 390×844 (phone), 820×1180 (tablet portrait), 1180×820 (tablet landscape), 1440×900 (desktop), in light and dark, German and English, with seed data loaded.
2. Look at the screenshots yourself and review them critically against 9.1-9.6, including the character and copy rules in 9.6. Check alignment, spacing rhythm, truncation of long German words (e.g. "Zwiebelrostbraten", "Ober-/Unterhitze"), contrast, empty and error states.
3. Fix what you find, re-capture, then commit. Store a curated set in `docs/screenshots/` for the README.

---

## 10. Internationalization

- English and German from day one, everything translatable: no hardcoded user-facing strings in components (add a lint rule or check script that fails on untranslated literals and missing keys).
- Locale files: `apps/app/src/i18n/{en,de}.json`, namespaced by feature. Pluralization and interpolation via i18next.
- Language follows the system by default, switchable in settings.
- Recipe content has its own languages, independent of the UI (3.5). AI answers in the language of the text it works on. Recipe translation creates a `RecipeTranslation`, never a copy.
- Parser, duration detection and units support both languages regardless of UI language.
- Server returns error codes; the client translates them. Server-rendered content (e.g. e-mail-less invites) also uses translation keys.
- README in English (`README.md`) and German (`README.de.md`).

---

## 11. Seed data and tests

- `pnpm seed:demo` creates a demo household with ~8 generic recipes in both languages, including:
  - Korvapuusti (Finnish cinnamon buns) with variants "Vegan", "Gluten-free", "Without cardamom" and 3 versions on the original.
  - A weeknight pasta, a curry with rice (good for the multi-dish timeline), a soup, a salad, a bread, a sheet-pan dish, a dessert.
  - A few cook sessions with ratings, deviations (to trigger repeated-deviation detection), and a guest taster "Guest" with one "disliked" verdict.
  - Use self-made or royalty-free photos only, or the typographic placeholder; never scrape images.
  Seed data is for development and screenshots; never loaded automatically in production. The demo also creates a second personal library ("Backen") and a household library, assigns categories to all recipes, and gives Korvapuusti a gallery of several placeholder images.
- The collection (3.3) is separate from the demo seed and is loaded in production when `COLLECTIONS_ENABLED=true`.
- Tests:
  - `packages/core`: high coverage, table-driven tests for parser (≥100 cases de/en), units, scaling, durations, diff, deviation detection, diet checks, shopping aggregation, leftovers, scheduler, sync merge.
  - Server: integration tests with PGlite (or Testcontainers if Docker exists) for auth, access policy (incl. personal vs. household libraries, read-only collection), sync push/pull, invites, multi-image upload, collection import (new, changed, removed files), fork on log, AI job flow with mocked provider.
  - App: component tests for critical UI logic; Playwright E2E on the web build for: onboarding -> create recipe -> cook with two timers -> log with deviation -> save as new version -> compare versions; plan week -> shopping list -> leftover suggestion.

---

## 12. Milestones and priorities

Work strictly in this order. Each milestone ends with: tests green, typecheck/lint clean, web export builds, `PROGRESS.md` updated, commit. UI milestones also run the visual QA (9.9).

**M0: Foundation**
Monorepo, tooling (ESLint, Prettier, Vitest, strict TS), CI workflow, Docker skeleton, server with `/api/health` and `/api/meta`, Expo app shell with routing, design tokens, fonts, own base components (Text, Button, Input, Sheet, ListRow, Tabs, Stepper), i18n setup, light/dark theme, `docs/` files created, spec copied to `docs/SPEC.md`.

**M1: Accounts, households, sync**
Auth, invites, households and tasters, local SQLite schema, sync engine (outbox, push, pull, HLC, tombstones), media upload queue with EXIF stripping, onboarding incl. server address. Tests for sync merge and access policy.

**M2: Recipes**
Libraries (personal, household), categories with built-in seed and custom categories, galleries with multi-upload, provenance and "KI" chip, original language and translations (3.5) with the "Rezeptsprachen" setting, library screen with switcher and category chips, search and filters, recipe detail, editor with live ingredient parser, scaling (servings + pan), units, duration/temperature tokens, variants and versions, version diff view, best-version pointer, diet consistency check, Markdown export. `docs/DATA_MODEL.md` and `pnpm docs:schema` in place.

**M2b: Collection**
Recipe file format and JSON Schema, `collection:validate` and `collection:new`, server import on start, read-only collection library in the app, fork on log/edit, contribution docs, `collection:stats`, menus format, and a starter set of 12 AI-generated recipes (German and international, easy to complex).

**M3: Cook mode, timers, log**
Cook mode, last-time banner, timer engine and dock, local notifications, cook log with ratings, photos, deviations, tasters, "save as new version/variant", repeated-deviation detection, effort reality check.

**M4: AI**
Provider abstraction, job queue, photo import with side-by-side review, URL import (JSON-LD first), text import, variant generation with per-change reasons, improvement suggestions, nutrition, ingredient enrichment, substitutions in cook mode. Everything hidden when `AI_PROVIDER=none`.

**M5: Plan, shopping, pantry**
Week planner with taster warnings, shopping list aggregation (exact amounts, no package rounding) and aisle grouping, bought amounts on check-off, live shared list with per-field merge, pantry, deduct after cooking, "What can I cook?", leftover calculation and leftover meal on any day *(corrected by the owner on 2026-12-22, was: weekend)*.

**M6: Multi-dish timeline**
Backward scheduler, timeline UI with now line, equipment and cook constraints, notifications for upcoming starts, adjustments.

**M7: Platform polish**
Android ongoing timer notification, iOS Live Activity behind flag (+ docs), iPad two-pane layouts and keyboard shortcuts, web keyboard shortcuts, print stylesheet, installable web app, export/import of full data.

**M8: Final polish and release readiness**
Full visual QA pass, accessibility pass (screen reader labels, focus order, dynamic type, touch targets ≥ 44 pt), empty/error/loading states everywhere, performance check (library with 500 recipes stays smooth), README (EN + DE) with screenshots, SELF_HOSTING, BUILDING_APPS, IOS_FREE_ACCOUNT, DECISIONS, KNOWN_ISSUES, secret scan, final `docker compose up` smoke test.

Work in this order and finish every milestone. Do not start polishing M7 before M5 works.

**M9: Collection content**
Write the full collection described in 3.3.1 in batches of 10 recipes (validate, check stats, commit after each batch, update `PROGRESS.md`), then the menus. Run the visual QA once more with the collection loaded.

**After M9: optional extras.** Do not build these on your own. When M9 is done, list them for the owner with a one-line effort estimate each and ask which ones to build: TOTP two-factor login, passkeys, OIDC login, public share links, S3 storage, importers for other apps, voice commands in cook mode, service-worker offline for web if not done in M7, plus any feature ideas you collected along the way.

---

## 13. Code quality

- Small, well-named modules; domain logic in `packages/core`, not in components.
- Comments explain *why*, not *what*. No comment noise narrating obvious code.
- No unused dependencies; justify every new dependency in one line in `docs/DECISIONS.md` if it is non-obvious.
- Accessible components by default (roles, labels, focus states).
- Consistent error handling: typed errors in core, error codes at the API boundary, translated messages in the UI.
- README written for humans: what Kirja is, screenshots, features in plain sentences, quick start with Docker, building the apps, configuration table, license. No emoji, no badges wall, no hype words.

---

## 14. Final checklist (before you stop)

- [ ] `pnpm install && pnpm lint && pnpm typecheck && pnpm test` pass from a clean clone.
- [ ] `npx expo export -p web` and `npx expo prebuild --clean` succeed.
- [ ] `docker compose up -d` (if Docker is available) starts app + db; `/api/health` OK; web app loads; register first user works.
- [ ] App works with `AI_PROVIDER=none`.
- [ ] Offline: create, edit, cook, log, check off shopping items in airplane mode; everything syncs afterwards.
- [ ] Two timers in parallel survive closing and reopening the app.
- [ ] German and English complete; no missing keys.
- [ ] `docs/DATA_MODEL.md` complete (glossary, diagrams, every entity and enum, JSON example); `pnpm docs:schema` output up to date.
- [ ] `pnpm collection:validate` and `pnpm collection:stats` pass; collection appears in the app; AI-generated recipes show the "KI" chip.
- [ ] A user with recipe language English only sees recipes available in English; the language switch on a recipe works; editing a recipe marks changed lines in its translations as missing.
- [ ] Visual QA screenshots reviewed against section 9; nothing from 9.5 present.
- [ ] No personal data or secrets in the repository; secret scan clean; `.env.example` complete.
- [ ] Security baseline from 8.4 implemented; access-policy tests pass; `SECURITY.md` written; `pnpm audit` shows no high/critical issues.
- [ ] `PROGRESS.md`, `docs/DECISIONS.md`, `docs/KNOWN_ISSUES.md` up to date.

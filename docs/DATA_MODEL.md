# Data model

Kirja stores everything as rows of 26 synced tables. The same description in `packages/contracts/src/model` produces the Postgres tables of the server, the SQLite tables of every device and the validation of all requests. The column reference with every type is generated into [DATA_MODEL.generated.md](DATA_MODEL.generated.md). This file explains what the tables mean and how they work together.

## 1. Glossary

- **Household**: people who cook and shop together. They share a plan, a shopping list, a pantry, tasters and household libraries. A user can belong to several and picks one as active.
- **Library**: a named collection of recipes. Every recipe lives in exactly one library, and the kind of the library decides who sees it: `personal` (one user), `household` (all members) or `collection` (read only, provided by the server).
- **Collection**: the library the server fills from recipe files in the repository. People read and cook its recipes. Editing one copies it into their own library first.
- **Recipe**: the dish. It holds what all its versions share: library, tags, categories, gallery, origin. Its text lives in versions.
- **Variant**: a branch of a recipe such as "Original", "Vegan" or "Without cardamom". Each variant has its own line of versions and can promise diets or leave out ingredients.
- **Version**: an immutable snapshot of a variant: title, amounts, ingredients, steps, times. Saving a change creates the next version. One version per variant is the best one.
- **Translation**: the texts of one version in another language. Amounts, units and timers belong to the version and are never translated.
- **Category**: a value of one facet, for example "Dessert" of the facet course. Built-in categories are the same everywhere, households can add their own.
- **Media**: a photo. The row carries what is known about it, the file is uploaded separately in three sizes.
- **Cook session**: one time a version was cooked, with ratings, notes and deviations. Also called a cook log.
- **Deviation**: something done differently while cooking, for example more butter. When the same deviation comes back, Kirja offers to make it part of the next version.
- **Taster**: someone who eats along, with or without an account. Tasters give verdicts on cooked dishes and have diets and dislikes.

## 2. Diagrams

All entities:

```mermaid
erDiagram
  HOUSEHOLD ||--o{ HOUSEHOLD_MEMBER : has
  HOUSEHOLD ||--o{ LIBRARY : owns
  HOUSEHOLD ||--o{ TASTER : "eats with"
  HOUSEHOLD ||--o{ CATEGORY : adds
  HOUSEHOLD ||--o{ INGREDIENT : catalog
  HOUSEHOLD ||--o{ MEAL_PLAN_ENTRY : plans
  HOUSEHOLD ||--o{ SHOPPING_LIST : buys
  HOUSEHOLD ||--o{ PANTRY_ITEM : stores
  HOUSEHOLD ||--o{ STORE : "shops at"
  USER ||--o{ HOUSEHOLD_MEMBER : is
  USER ||--o{ LIBRARY : owns
  USER ||--|| USER_SETTINGS : has
  USER ||--o{ TIMER : runs
  LIBRARY ||--o{ RECIPE : contains
  RECIPE ||--o{ RECIPE_VARIANT : has
  RECIPE_VARIANT ||--o{ RECIPE_VERSION : has
  RECIPE_VARIANT ||--o{ VARIANT_TRANSLATION : "named as"
  RECIPE_VERSION ||--o{ RECIPE_TRANSLATION : "translated as"
  RECIPE_VERSION ||--o| VERSION_NUTRITION : estimates
  RECIPE ||--o{ RECIPE_CATEGORY : "is in"
  CATEGORY ||--o{ RECIPE_CATEGORY : groups
  RECIPE ||--o{ RECIPE_MEDIA : gallery
  MEDIA ||--o{ RECIPE_MEDIA : "shown in"
  RECIPE_VERSION ||--o{ COOK_SESSION : "cooked as"
  COOK_SESSION ||--o{ TASTER_FEEDBACK : has
  TASTER ||--o{ TASTER_FEEDBACK : gives
  COOK_SESSION ||--o{ SESSION_MEDIA : photos
  MEDIA ||--o{ SESSION_MEDIA : "shown in"
  SHOPPING_LIST ||--o{ SHOPPING_ITEM : lists
  INGREDIENT ||--o{ SHOPPING_ITEM : "bought as"
  INGREDIENT ||--o{ PANTRY_ITEM : "kept as"
  RECIPE ||--o{ MEAL_PLAN_ENTRY : planned
  MENU }o--o{ RECIPE : "serves"
```

Recipes:

```mermaid
erDiagram
  LIBRARY ||--o{ RECIPE : contains
  RECIPE ||--|{ RECIPE_VARIANT : has
  RECIPE_VARIANT ||--|{ RECIPE_VERSION : has
  RECIPE_VERSION ||--o{ RECIPE_VERSION : "parent of"
  RECIPE_VERSION ||--o{ RECIPE_TRANSLATION : "translated as"
  RECIPE_VARIANT ||--o{ VARIANT_TRANSLATION : "named as"
  RECIPE ||--o{ RECIPE_CATEGORY : "is in"
  CATEGORY ||--o{ RECIPE_CATEGORY : groups
  RECIPE ||--o{ RECIPE_MEDIA : gallery
  MEDIA ||--o{ RECIPE_MEDIA : "shown in"
```

Cooking:

```mermaid
erDiagram
  RECIPE_VERSION ||--o{ COOK_SESSION : "cooked as"
  COOK_SESSION ||--o| RECIPE_VERSION : "led to"
  COOK_SESSION ||--o{ TASTER_FEEDBACK : has
  TASTER ||--o{ TASTER_FEEDBACK : gives
  COOK_SESSION ||--o{ SESSION_MEDIA : photos
  USER ||--o{ TIMER : runs
  COOK_SESSION ||--o{ TIMER : started
```

Planning and shopping:

```mermaid
erDiagram
  HOUSEHOLD ||--o{ MEAL_PLAN_ENTRY : plans
  RECIPE ||--o{ MEAL_PLAN_ENTRY : planned
  HOUSEHOLD ||--o{ SHOPPING_LIST : has
  SHOPPING_LIST ||--o{ SHOPPING_ITEM : lists
  STORE ||--o{ SHOPPING_LIST : "sorted for"
  HOUSEHOLD ||--o{ INGREDIENT : catalog
  INGREDIENT ||--o{ SHOPPING_ITEM : "bought as"
  INGREDIENT ||--o{ PANTRY_ITEM : "kept as"
```

Accounts:

```mermaid
erDiagram
  USER ||--o{ AUTH_SESSION : "signed in on"
  USER ||--o{ HOUSEHOLD_MEMBER : is
  HOUSEHOLD ||--o{ HOUSEHOLD_MEMBER : has
  USER ||--o{ INVITE : creates
  HOUSEHOLD ||--o{ INVITE : "joined by"
  USER ||--|| USER_SETTINGS : has
  USER ||--o{ REVOCATION : "lost access"
```

## 3. Entities

### Columns every synced table has

| Field       | Type   | Null | Default | Description                                               | Example                                |
| ----------- | ------ | ---- | ------- | --------------------------------------------------------- | -------------------------------------- |
| `id`        | text   | no   |         | UUIDv7, created on the device that creates the row        | `0193e1a0-0000-7000-8000-000000000010` |
| `createdAt` | bigint | no   |         | Milliseconds since 1970                                   | `1797800000000`                        |
| `updatedAt` | bigint | no   |         | Time of the last write                                    | `1797800000000`                        |
| `hlc`       | text   | no   |         | Hybrid logical clock of the last write, decides conflicts | `001797800000000:0000:8f3a1c2b9e01`    |
| `fieldHlc`  | json   | yes  | null    | Clock per field, only in tables merged by field           | `{"quantity":"001797800000000:..."}`   |
| `deletedAt` | bigint | yes  | null    | Set when deleted. The row stays as a tombstone            | `null`                                 |
| `serverRev` | bigint | no   | 0       | Revision the server gave the row when it accepted it      | `463`                                  |

**Sync behavior.** Every table is merged in one of three ways, see [SYNC.md](SYNC.md):

- **append**: written once and never changed. Versions and cook logs. A second write of the same id is ignored.
- **row**: the write with the newest clock replaces the whole row.
- **field**: the newest clock wins for each field on its own, so two people checking off different items, or changing amount and text of the same item, both keep their change.

**Delete behavior.** Synced rows are never removed by the app. Deleting sets `deletedAt`, the row travels to all devices as a tombstone and screens hide it. Deleting a recipe sets `deletedAt` on the recipe and all rows that carry its `recipeId`. Losing access to a household, library or recipe is different: the server records a revocation and devices remove those rows completely.

**Access.** Every table has a scope that decides who receives a row: the rows of a user, of a household, of a library, or of a recipe (and through it of its library). The only place that decides this is `apps/server/src/policy.ts`.

**Indexes.** Every synced table has an index on `serverRev` for pulls, plus one on each column that points to its scope (`householdId`, `libraryId`, `recipeId` and so on). The full list is in the reference.

Fields below are the domain fields. Defaults are those the app writes, the database itself requires every value.

### households

People who cook and shop together. Scope household, merged by row.

| Field                | Type | Null | Default    | Description                         | Example       |
| -------------------- | ---- | ---- | ---------- | ----------------------------------- | ------------- |
| `name`               | text | no   | "Haushalt" | Name chosen by the members          | `"Altbau"`    |
| `hiddenCategoryKeys` | json | no   | `[]`       | Built-in categories it does not use | `["holiday"]` |

Created by the server when a user registers without an invite, or with "New household". Every household has at least one owner.

### household_members

A user in a household, written by the server only. Scope household, merged by row.

| Field         | Type | Null | Default    | Description                       | Example   |
| ------------- | ---- | ---- | ---------- | --------------------------------- | --------- |
| `householdId` | text | no   |            | The household                     |           |
| `userId`      | text | no   |            | The member                        |           |
| `role`        | enum | no   | `"member"` | `owner` invites and changes roles | `"owner"` |
| `displayName` | text | no   |            | Name the other members see        | `"Mia"`   |

Invariant: one row per user and household. Leaving deletes the row and revokes the household for that user.

### libraries

A named collection of recipes. Scope library, merged by row.

| Field           | Type   | Null | Default | Description                           | Example             |
| --------------- | ------ | ---- | ------- | ------------------------------------- | ------------------- |
| `name`          | text   | no   |         | Name in the switcher                  | `"Backen"`          |
| `description`   | text   | no   | `""`    | Optional description                  | `""`                |
| `sortOrder`     | int    | no   | 0       | Position in the switcher              | `1`                 |
| `kind`          | enum   | no   |         | `personal`, `household`, `collection` | `"personal"`        |
| `ownerUserId`   | text   | yes  | null    | Owner of a personal library           |                     |
| `householdId`   | text   | yes  | null    | Owner of a household library          |                     |
| `collectionKey` | text   | yes  | null    | Stable key of a collection            | `"kirja-community"` |
| `archivedAt`    | bigint | yes  | null    | Set while archived                    | `null`              |

Invariants: exactly one of `ownerUserId`, `householdId`, `collectionKey` is set, matching `kind`. Registration creates "Meine Rezepte" or "My recipes", a new household creates "Haushalt". The library new recipes go to is `userSettings.defaultLibraryId`. Archiving hides the library and its recipes, nothing is deleted.

### user_settings

Settings of one user, the same on every device. The id equals the user id. Scope user, merged by row.

| Field                 | Type | Null | Default        | Description                                             | Example       |
| --------------------- | ---- | ---- | -------------- | ------------------------------------------------------- | ------------- |
| `userId`              | text | no   |                | The user                                                |               |
| `recipeLanguages`     | json | no   | UI language    | Languages the user reads recipes in, ordered            | `["de","en"]` |
| `units`               | enum | no   | `"metric"`     | `metric` or `imperial`                                  | `"metric"`    |
| `ovenMode`            | enum | no   | `"top_bottom"` | Oven temperatures are converted to this                 | `"fan"`       |
| `defaultLibraryId`    | text | yes  | personal       | Where new recipes go                                    |               |
| `activeHouseholdId`   | text | yes  | first one      | Household shown at the moment                           |               |
| `showCollectionInAll` | bool | no   | true           | Collection appears under "All"                          | `true`        |
| `burners`             | int  | no   | 4              | For the cooking timeline                                | `4`           |
| `ovens`               | int  | no   | 1              | For the cooking timeline                                | `1`           |
| `cooks`               | int  | no   | 1              | People cooking at the same time                         | `1`           |
| `timerSound`          | text | no   | `"bell"`       | Sound of finished timers                                | `"bell"`      |
| `purchasesToPantry`   | bool | no   | true           | Checked off items go into the pantry                    | `true`        |
| `disabledAiFeatures`  | json | no   | `[]`           | Groups of AI features switched off, `all` for every one | `["photos"]`  |

### tasters

Someone who eats along. Scope household, merged by row.

| Field              | Type | Null | Default | Description                   | Example           |
| ------------------ | ---- | ---- | ------- | ----------------------------- | ----------------- |
| `householdId`      | text | no   |         | The household                 |                   |
| `name`             | text | no   |         | Name                          | `"Paula"`         |
| `linkedUserId`     | text | yes  | null    | Account of the person         |                   |
| `preferencesText`  | text | no   | `""`    | What the person likes         | `"mag es scharf"` |
| `dietTags`         | json | no   | `[]`    | Diets, see enums              | `["vegetarian"]`  |
| `avoidIngredients` | json | no   | `[]`    | Ingredients the person avoids | `["Koriander"]`   |

Every member gets a linked taster when joining, so verdicts of members and guests look the same.

### categories

A value of one facet. Scope category: built-in rows (`householdId` null) reach everyone, own ones only the household. Merged by row.

| Field         | Type   | Null | Default | Description               | Example                             |
| ------------- | ------ | ---- | ------- | ------------------------- | ----------------------------------- |
| `facet`       | enum   | no   |         | See enums                 | `"course"`                          |
| `key`         | text   | no   |         | Stable key                | `"dessert"`                         |
| `names`       | json   | no   |         | Name per language         | `{"de":"Nachtisch","en":"Dessert"}` |
| `householdId` | text   | yes  | null    | Set for own categories    |                                     |
| `sortOrder`   | int    | no   | 0       | Position within the facet | `4`                                 |
| `archivedAt`  | bigint | yes  | null    | No longer offered         | `null`                              |

The server writes the built-in categories with fixed ids at every start, so all servers and devices agree on them. Households hide built-in ones through `households.hiddenCategoryKeys` instead of changing them.

### recipes

The dish. Scope recipe, merged by row.

| Field                 | Type   | Null | Default  | Description                                    | Example         |
| --------------------- | ------ | ---- | -------- | ---------------------------------------------- | --------------- |
| `libraryId`           | text   | no   |          | Library it lives in, decides visibility        |                 |
| `createdByUserId`     | text   | yes  |          | Who added it, null for the collection          |                 |
| `titleCache`          | text   | no   |          | Title of the best version of the first variant | `"Korvapuusti"` |
| `originalLanguage`    | text   | no   |          | Language it was written in                     | `"de"`          |
| `coverMediaId`        | text   | yes  | null     | Picture in lists                               |                 |
| `tags`                | json   | no   | `[]`     | Free tags                                      | `["Blech"]`     |
| `sourceName`          | text   | yes  | null     | Where it comes from, such as a person or book  | `"Oma"`         |
| `origin`              | enum   | no   | `"user"` | Who wrote it, see enums                        | `"user"`        |
| `aiModel`             | text   | yes  | null     | Provider and model when AI was involved        | `null`          |
| `aiTask`              | text   | yes  | null     | What the AI did                                | `null`          |
| `authors`             | json   | no   | `[]`     | Authors of a collection recipe                 | `[]`            |
| `forkedFromRecipeId`  | text   | yes  | null     | Recipe this is a copy of                       | `null`          |
| `forkedFromVersionId` | text   | yes  | null     | Version the copy started from                  | `null`          |
| `defaultVariantId`    | text   | yes  |          | Variant shown first                            |                 |
| `collectionSlug`      | text   | yes  | null     | File name in the collection                    | `null`          |
| `archivedAt`          | bigint | yes  | null     | Set while archived                             | `null`          |

Invariants: a recipe has at least one variant, `defaultVariantId` points to one of them and cannot be deleted. Moving a recipe changes `libraryId` only, so it keeps all versions and logs. Copying creates a new recipe with new ids for all rows and keeps every version, except copies out of the collection, which start from the version that was shown. `titleCache` and `coverMediaId` are kept current by the app for fast lists. An archived recipe leaves all lists and waits in the archive view until it is restored, archived collection recipes are not shown there.

### recipe_variants

A branch of a recipe. Scope recipe, merged by row.

| Field                 | Type | Null | Default | Description                                  | Example        |
| --------------------- | ---- | ---- | ------- | -------------------------------------------- | -------------- |
| `recipeId`            | text | no   |         | The recipe                                   |                |
| `name`                | text | no   |         | Name in the original language                | `"Vegan"`      |
| `description`         | text | no   | `""`    | What makes it different                      | `""`           |
| `dietTags`            | json | no   | `[]`    | Diets it promises                            | `["vegan"]`    |
| `excludedIngredients` | json | no   | `[]`    | Ingredients it must not contain              | `["Kardamom"]` |
| `forkedFromVersionId` | text | yes  | null    | Version it branched from, null for the first |                |
| `bestVersionId`       | text | yes  | null    | Pinned best version, null means the latest   | `null`         |
| `sortOrder`           | int  | no   | 0       | Position in the switcher                     | `1`            |

Invariants: exactly one best version per variant: the pinned one, or the newest when nothing is pinned. A minor correction of the pinned version moves the pin to the correction. The recipe page checks the ingredients of the shown version against `dietTags` and `excludedIngredients` and warns about lines that break the promise. The first variant is called "Original" on screen whatever its stored name.

### recipe_versions

An immutable snapshot of a variant. Scope recipe, merged by append.

| Field                  | Type  | Null | Default  | Description                              | Example                             |
| ---------------------- | ----- | ---- | -------- | ---------------------------------------- | ----------------------------------- |
| `recipeId`             | text  | no   |          | The recipe                               |                                     |
| `variantId`            | text  | no   |          | The variant                              |                                     |
| `parentVersionId`      | text  | yes  | null     | Version it was made from                 |                                     |
| `number`               | int   | no   |          | Counts up from 1 within the variant      | `3`                                 |
| `isMinor`              | bool  | no   | false    | A correction, does not move the best one | `false`                             |
| `language`             | text  | no   |          | Language of the texts                    | `"de"`                              |
| `title`                | text  | no   |          | Title                                    | `"Korvapuusti"`                     |
| `description`          | text  | no   | `""`     | Short introduction                       |                                     |
| `servings`             | float | no   | 4        | Servings or pieces the amounts are for   | `12`                                |
| `yieldText`            | text  | yes  | null     | What it makes                            | `"Stück"`                           |
| `difficulty`           | enum  | yes  | null     | `easy`, `medium`, `hard`                 | `"medium"`                          |
| `times`                | json  | no   |          | prep, active, passive, total in minutes  | `{"prepMin":40,...}`                |
| `pan`                  | json  | yes  | null     | Pan the amounts are for                  | `{"shape":"round","diameterCm":26}` |
| `ingredientGroups`     | json  | no   |          | Groups of ingredient lines               | see example                         |
| `steps`                | json  | no   |          | Steps with timers and temperature        | see example                         |
| `notes`                | text  | no   | `""`     | Notes of the author                      |                                     |
| `source`               | json  | no   | manual   | Where it came from                       | `{"kind":"manual",...}`             |
| `origin`               | enum  | no   | `"user"` | Who wrote this version                   | `"ai_edited"`                       |
| `aiModel`              | text  | yes  | null     | Provider and model                       | `null`                              |
| `aiTask`               | text  | yes  | null     | What the AI did                          | `null`                              |
| `changeSummary`        | json  | no   | `[]`     | Structured diff to the parent            | see example                         |
| `changeNote`           | text  | yes  | null     | Why, in the words of the cook            | `"Teig war etwas trocken"`          |
| `createdFromSessionId` | text  | yes  | null     | Cook log it came from                    | `null`                              |
| `createdByUserId`      | text  | yes  |          | Who saved it                             |                                     |

Invariants: versions are never updated, only created or deleted together with their recipe. Saving unchanged content creates no version. Ingredient lines, steps and timers keep their ids from version to version, which is what makes diffs, translations and deviations work across versions. Editing an AI version keeps the label as `ai_edited`. Photos are not part of a version, the gallery belongs to the recipe.

Content shapes, all validated with zod:

- **Ingredient line**: `id`, `quantity` (number, `{min,max}` or null for "to taste"), `unit` (unit code or null), `ingredientId` (catalog entry or null), `displayName`, `preparation`, `optional`, `note`.
- **Step**: `id`, `text`, `ingredientLineIds`, `mediaIds`, `timers` (`id`, `label`, `durationSec`, `maxDurationSec`, `kind` passive or active), `temperature` (`value`, `unit` C or F, `ovenMode`), `dependsOnStepIds` (null means the previous step), `canHoldMin`, `equipment`.
- **Change**: `target`, `targetId`, `kind` (added, removed, changed, moved), `field`, `from`, `to`, `reason`.

### recipe_translations

Texts of one version in another language. Scope recipe, merged by row.

| Field                    | Type | Null | Default  | Description                            | Example                                 |
| ------------------------ | ---- | ---- | -------- | -------------------------------------- | --------------------------------------- |
| `recipeId`               | text | no   |          | The recipe                             |                                         |
| `versionId`              | text | no   |          | The translated version                 |                                         |
| `language`               | text | no   |          | Language of the translation            | `"en"`                                  |
| `title`                  | text | no   |          | Title, empty while missing             | `"Korvapuusti"`                         |
| `description`            | text | no   | `""`     | Introduction                           |                                         |
| `notes`                  | text | no   | `""`     | Notes                                  |                                         |
| `yieldText`              | text | yes  | null     | What it makes                          | `"pieces"`                              |
| `groups`                 | json | no   | `{}`     | Group names by index                   | `{"0":"Dough"}`                         |
| `ingredients`            | json | no   | `{}`     | Texts by ingredient line id            | `{"l-milk":{"displayName":"milk",...}}` |
| `steps`                  | json | no   | `{}`     | Text and timer labels by step id       | `{"s-knead":{"text":"...",...}}`        |
| `origin`                 | enum | no   | `"user"` | `user`, `ai`, `ai_edited`, `community` | `"user"`                                |
| `aiModel`                | text | yes  | null     | Provider and model                     | `null`                                  |
| `translatedFromLanguage` | text | no   |          | Language it was made from              | `"de"`                                  |
| `createdByUserId`        | text | yes  |          | Who wrote it                           |                                         |

Invariants: at most one translation per version and language. A translation is complete when every line and step of its version has a text, otherwise the recipe page says it is incomplete and offers to finish it. A new version carries the translations of its parent forward for all unchanged lines and steps. Editing the recipe in a translated language either updates the translation and only changes amounts in the original, or makes that language the new original, in which case the old original becomes a translation.

### variant_translations

Name and description of a variant in another language. Scope recipe, merged by row. Fields: `recipeId`, `variantId`, `language` (`"en"`), `name` (`"Without cardamom"`), `description`, `origin`. One row per variant and language. Screens use the first language of `recipeLanguages` that has a name, then the stored name.

### recipe_categories

Puts a recipe into a category. Scope recipe, merged by row. Fields: `recipeId`, `categoryId`. Invariant: one row per pair, removing a category deletes the row. Deleting a category only removes these rows, never recipes.

### version_nutrition

Estimated nutrition per serving of one version. Scope recipe, merged by row. Fields: `recipeId`, `versionId`, `kcal` (`412`), `proteinG`, `carbsG`, `fatG`, `fiberG`, `assumptions` (`["1 Ei = 55 g"]`), `origin` (`ai` or `user`), `aiModel`. Filled by the AI features of M4.

### media

A photo. Scope media: visible to its owner and, once `recipeId` is set, to everyone who may see that recipe. Merged by row.

| Field               | Type   | Null | Default   | Description                            | Example                          |
| ------------------- | ------ | ---- | --------- | -------------------------------------- | -------------------------------- |
| `ownerUserId`       | text   | yes  |           | Who added it                           |                                  |
| `recipeId`          | text   | yes  | null      | Recipe it belongs to                   |                                  |
| `kind`              | enum   | no   | `"photo"` | Type of file                           | `"photo"`                        |
| `width`             | int    | yes  | null      | Known after the upload                 | `1600`                           |
| `height`            | int    | yes  | null      | Known after the upload                 | `1200`                           |
| `blurhash`          | text   | yes  | null      | Tiny preview                           | `"LKO2?U%2Tw=w]~RBVZRi};RPxuwH"` |
| `takenAt`           | bigint | yes  | null      | When it was taken                      | `null`                           |
| `uploadedAt`        | bigint | yes  | null      | Set by the server once it has the file | `1797800000000`                  |
| `copiedFromMediaId` | text   | yes  | null      | Photo it shares the file with          | `null`                           |

The device inserts the row at once and uploads the file later from its queue. The server removes location data, stores the sizes `320`, `960` and `1920` and fills width, height, blurhash and `uploadedAt`. Copies of recipes get new media rows that share the file through `media_files`.

### recipe_media

A picture in the gallery of a recipe, or a photographed cookbook page. Scope recipe, merged by row. Fields: `recipeId`, `mediaId`, `sortOrder` (`0`), `role` (`gallery` or `source_scan`), `caption` (`"Frisch aus dem Ofen"`), `variantId` and `versionId` (what the picture shows, optional). The first gallery picture by `sortOrder` is the cover. A recipe has at most 20 pictures.

### ingredients

The ingredient catalog of a household: names it is recognized by, aisle, conversions and diet flags. Scope household, merged by row.

| Field           | Type  | Null | Default    | Description                                                    | Example                                                                            |
| --------------- | ----- | ---- | ---------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `householdId`   | text  | no   |            | The household                                                  |                                                                                    |
| `baseKey`       | text  | yes  | null       | Key in the built-in catalog                                    | `"butter"`                                                                         |
| `names`         | json  | no   |            | Names per language                                             | `{"de":["Butter"],"en":["butter"]}`                                                |
| `aisle`         | text  | no   | `"other"`  | Aisle in the store                                             | `"dairy"`                                                                          |
| `densityGPerMl` | float | yes  | null       | For volume and weight                                          | `0.91`                                                                             |
| `pieceWeightG`  | float | yes  | null       | Weight of one piece                                            | `null`                                                                             |
| `flags`         | json  | no   | `[]`       | Diet flags, see enums                                          | `["dairy","lactose"]`                                                              |
| `perishability` | enum  | no   | `"medium"` | `low`, `medium`, `high`                                        | `"medium"`                                                                         |
| `defaultUnit`   | enum  | yes  | null       | Unit it is bought in                                           | `"g"`                                                                              |
| `price`         | json  | yes  | null       | Last price: amount, currency, for how much, day                | `{"amount":2.29,"currency":"EUR","quantity":250,"unit":"g","paidOn":"2026-12-24"}` |
| `energy`        | json  | yes  | null       | Kilocalories per 100 g or ml, and whether AI guessed them      | `{"kcal":741,"per":"g","isEstimate":false}`                                        |
| `packages`      | json  | yes  | null       | Packages with a barcode: number, name, amount                  | `[{"code":"4006381333931","text":"Butter","quantity":250,"unit":"g"}]`             |
| `origin`        | enum  | yes  | null       | `user`, `ai`, `ai_edited`, null when built in or not described | `"ai"`                                                                             |

Entries without a `baseKey` belong to the household alone and count before built-in ones of the same name.

The catalog learns: saving a recipe adds an entry for every ingredient name it does not know yet, from the built-in catalog when the name matches one. The active household learns from all recipes of its members, also from private ones, so that the shopping list knows the aisle.

### cook_sessions

One time a version was cooked. Scope recipe, merged by append, so a log is never changed after saving. Visibility follows the library of the recipe.

| Field                | Type   | Null | Default | Description                                | Example                 |
| -------------------- | ------ | ---- | ------- | ------------------------------------------ | ----------------------- |
| `recipeId`           | text   | no   |         | The recipe                                 |                         |
| `variantId`          | text   | no   |         | The cooked variant                         |                         |
| `versionId`          | text   | no   |         | The cooked version                         |                         |
| `userId`             | text   | no   |         | Who cooked                                 |                         |
| `householdId`        | text   | yes  |         | Household it was cooked in                 |                         |
| `startedAt`          | bigint | yes  | null    | Start of cook mode, null when logged later | `1797806000000`         |
| `finishedAt`         | bigint | no   |         | When the dish was done                     | `1797813200000`         |
| `activeSeconds`      | int    | yes  | null    | Measured in cook mode                      | `3600`                  |
| `servings`           | float  | no   |         | Servings cooked                            | `12`                    |
| `deviations`         | json   | no   | `[]`    | What was done differently                  | see example             |
| `ratingOverall`      | int    | yes  | null    | 1 to 5                                     | `5`                     |
| `ratingTaste`        | int    | yes  | null    | 1 to 5                                     | `5`                     |
| `effort`             | enum   | yes  | null    | `easy`, `ok`, `hard`                       | `"ok"`                  |
| `result`             | enum   | yes  | null    | `failed`, `ok`, `great`                    | `"great"`               |
| `cookAgain`          | enum   | yes  | null    | `yes`, `maybe`, `no`                       | `"yes"`                 |
| `notes`              | text   | no   | `""`    | Notes for the next time                    | `"12 Minuten reichen."` |
| `resultingVersionId` | text   | yes  | null    | Version created from this log              | `null`                  |

A deviation has `id`, `kind` (see enums), `targetId` (ingredient line or step), `timerId`, `from`, `to` and `note`. Because line and step ids stay the same across versions, the same deviation can be recognized in logs of different versions.

### taster_feedback

What one taster thought of one cooked dish. Scope recipe, merged by row. Fields: `recipeId`, `sessionId`, `tasterId`, `verdict` (see enums), `note` (`"zu süß"`). One row per taster and session. Someone who ate along without saying anything is stored as `neutral`.

### session_media

A photo of one cooked dish. Scope recipe, merged by row. Fields: `recipeId`, `sessionId`, `mediaId`, `sortOrder`, `caption`. These photos also appear at the end of the gallery of the recipe and can be promoted into it.

### timers

A kitchen timer of one user, shared by all their devices. Scope user, merged by row.

| Field                    | Type   | Null | Default     | Description                                  | Example         |
| ------------------------ | ------ | ---- | ----------- | -------------------------------------------- | --------------- |
| `userId`                 | text   | no   |             | Owner                                        |                 |
| `label`                  | text   | no   |             | Name                                         | `"Backen"`      |
| `colorKey`               | int    | no   | 0           | Color of the dish                            | `2`             |
| `recipeId`               | text   | yes  | null        | Recipe it came from                          |                 |
| `stepId`                 | text   | yes  | null        | Step it came from                            | `"s-bake"`      |
| `sessionId`              | text   | yes  | null        | Cook mode it came from                       |                 |
| `durationSec`            | int    | no   |             | Duration                                     | `720`           |
| `rangeMinSec`            | int    | yes  | null        | Lower end of a range, gives a soft alert     | `null`          |
| `state`                  | enum   | no   | `"running"` | `running`, `paused`, `finished`, `dismissed` | `"running"`     |
| `startedAt`              | bigint | no   |             | Start of the current run                     | `1797806000000` |
| `endsAt`                 | bigint | yes  |             | End while running                            | `1797806720000` |
| `remainingSecWhenPaused` | int    | yes  | null        | Rest while paused                            | `null`          |

A timer stores its end time, never a countdown, so it is right after a restart and on every device.

### menus

Several dishes of a collection that make one meal. Written by the server when it reads `menus/` of a collection, visible to everybody, merged by row. Fields: `householdId` (always null), `collectionKey`, `slug`, `texts` (`{"de": {"title": "Kaffeetafel", "description": ""}}`), `serveAt` (`"15:30"`), `servings`, `courses` (`[{"recipeId": "...", "variantId": null}]`).

### meal_plan_entries

A dish on a day. Scope household, merged by row.

| Field            | Type  | Null | Default    | Description                                 | Example         |
| ---------------- | ----- | ---- | ---------- | ------------------------------------------- | --------------- |
| `householdId`    | text  | no   |            | The household                               |                 |
| `date`           | text  | no   |            | Day                                         | `"2026-12-24"`  |
| `slot`           | enum  | no   | `"dinner"` | See enums                                   | `"dinner"`      |
| `recipeId`       | text  | no   |            | The dish                                    |                 |
| `variantId`      | text  | yes  | null       | Null means the default variant              |                 |
| `versionId`      | text  | yes  | null       | Null means always the best version          | `null`          |
| `recipeTitle`    | text  | no   |            | Title for members who cannot see the recipe | `"Korvapuusti"` |
| `servings`       | float | no   |            | Servings to cook                            | `6`             |
| `tasterIds`      | json  | no   | `[]`       | Who eats along                              |                 |
| `note`           | text  | no   | `""`       | Note                                        |                 |
| `isLeftoverMeal` | bool  | no   | false      | Planned to use up leftovers                 | `false`         |

A private recipe can be planned for the household. The others then see `recipeTitle`, servings and the shopping items it causes, and can copy the recipe into the household.

### shopping_lists

A list of a household. Scope household, merged by row. Fields: `householdId`, `name` (empty for the main list), `isMain` (exactly one main list per household, plans and recipes write to it), `storeId` (aisle order to sort by), `archivedAt`.

### shopping_items

Something to buy. Scope household, merged by field, so simultaneous check offs never get lost.

| Field            | Type   | Null | Default | Description                                 | Example                              |
| ---------------- | ------ | ---- | ------- | ------------------------------------------- | ------------------------------------ |
| `householdId`    | text   | no   |         | The household                               |                                      |
| `listId`         | text   | no   |         | The list                                    |                                      |
| `ingredientId`   | text   | yes  | null    | Catalog entry                               |                                      |
| `text`           | text   | no   |         | Name on the list                            | `"Butter"`                           |
| `quantity`       | float  | yes  | null    | Amount needed, never rounded to packages    | `175`                                |
| `unit`           | enum   | yes  | null    | Unit code                                   | `"g"`                                |
| `boughtQuantity` | float  | yes  | null    | Amount bought, only when different          | `250`                                |
| `boughtUnit`     | enum   | yes  | null    | Unit bought, only when different            | `"g"`                                |
| `sources`        | json   | no   | `[]`    | Dishes that need it and how much each needs | `[{"recipeId":"...","quantity":75}]` |
| `aisle`          | text   | no   |         | Aisle                                       | `"dairy"`                            |
| `manual`         | bool   | no   | false   | Typed in by a person                        | `false`                              |
| `ignorePantry`   | bool   | no   | false   | Buy the full amount despite the pantry      | `false`                              |
| `pantryItemId`   | text   | yes  | null    | Pantry item the purchase went to            |                                      |
| `checkedAt`      | bigint | yes  | null    | When checked off                            | `null`                               |
| `checkedBy`      | text   | yes  | null    | Who checked it off                          |                                      |

### pantry_items

Something the household has at home. Scope household, merged by field. Fields: `householdId`, `ingredientId`, `text` (`"Mehl"`), `quantity` and `unit` (null when nobody counted), `location` (`fridge`, `freezer`, `pantry`), `expiresOn` (`"2027-01-10"`), `expiresIsGuess` (true when nobody read or chose the date), `openedOn`, `checkedOn`.

### stores

A store with its own walking order. Scope household, merged by row. Fields: `householdId`, `name` (`"Markt am Eck"`), `aisleOrder` (`["produce","bakery","dairy"]`).

### Tables only on the server

These never reach a device. Their columns are in the reference.

- **users**: accounts. A deleted account keeps an empty row without email and password, because logs of a household still name it. `syncEpoch` goes up when the user gains access to older rows, so the next pull starts over.
- **auth_sessions**: one row per signed-in device. The refresh token rotates inside the row, and reusing an old token ends the session. A session ended from another device stays for a year with `ended_at`, and with `forget` when that device has to remove its data.
- **invites**: codes to join the server or a household, stored as hashes, with uses and expiry.
- **share_links**: public pages of recipes, one per variant. Deleting the row ends the link.
- **calendar_links**: private links to the plan, one per person and household. Deleting the row ends the link.
- **api_keys**: keys with which other programs read, stored as hashes, with the permissions, households, libraries and addresses they are limited to. Empty limits mean all. Deleting the row ends the key.
- **ai_usage**: tokens of the AI model, added up by day, person, task and model, kept for 13 months. Deleted accounts share the empty person. The cost is not stored, it comes from `ai_prices` in **server_settings**, next to the monthly limits in `ai_limits`.
- **server_months**: numbers of a month for the report, such as good and failed backups, kept without names. What was reported already is in `told` of **server_settings**.
- **password_links**: links to choose a new password, stored as hashes, one per person, valid once and for a day.
- **media_files**: which stored files a media row uses. Copies share files.
- **revocations**: access a user lost. Devices remove those rows on their next pull.
- **sync_state**: the single revision counter. Locking it orders all writes, so a pull never skips a revision.

On devices there are four more local tables: `meta` (cursor, clock, user), `outbox` (rows waiting to be sent), `rejected_changes` (changes the server refused, kept for the user) and `local_media` (files waiting for upload).

## 4. Enums

| Enum                    | Values                                                                                                                                                                                                                                                                                  | Meaning                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Library kind            | `personal`, `household`, `collection`                                                                                                                                                                                                                                                   | Owned by one user, shared by a household, provided read only by the server                                   |
| Member role             | `owner`, `member`                                                                                                                                                                                                                                                                       | Owners invite people and change roles                                                                        |
| Facet                   | `course`, `flavor`, `type`, `cuisine`, `occasion`, `custom`                                                                                                                                                                                                                             | Groups of categories. `custom` holds categories of a household that fit no other facet                       |
| Origin of a recipe      | `user`, `imported_url`, `imported_text`, `imported_photo`, `ai`, `ai_edited`, `community`                                                                                                                                                                                               | Written by hand, imported from a page, text or photo, written by AI, AI and then edited, from the collection |
| Origin of a translation | `user`, `ai`, `ai_edited`, `community`                                                                                                                                                                                                                                                  | Who translated it                                                                                            |
| Origin of nutrition     | `ai`, `user`                                                                                                                                                                                                                                                                            | Estimated or entered                                                                                         |
| Source kind             | `manual`, `photo`, `url`, `text`, `ai_variant`, `ai_leftovers`, `collection`                                                                                                                                                                                                            | How the recipe reached Kirja                                                                                 |
| Difficulty              | `easy`, `medium`, `hard`                                                                                                                                                                                                                                                                | How hard it is to cook                                                                                       |
| Diet tag                | `vegan`, `vegetarian`, `gluten_free`, `lactose_free`, `nut_free`, `low_carb`                                                                                                                                                                                                            | Diets of variants and tasters                                                                                |
| Ingredient flag         | `meat`, `fish`, `animal`, `dairy`, `lactose`, `egg`, `gluten`, `nuts`, `alcohol`, `high_carb`                                                                                                                                                                                           | What an ingredient contains. Diet tags are checked against these                                             |
| Unit                    | `g`, `kg`, `mg`, `ml`, `cl`, `dl`, `l`, `oz`, `lb`, `fl_oz`, `cup`, `pint`, `quart`, `tbsp`, `tsp`, `knife_tip`, `pinch`, `dash`, `drop`, `handful`, `piece`, `bunch`, `clove`, `can`, `pack`, `cube`, `tub`, `slice`, `sprig`, `stalk`, `leaf`, `head`, `sheet`, `bottle`, `jar`, `cm` | Stored unit codes. Names per language and conversions are in `packages/core`                                 |
| Oven mode               | `top_bottom`, `fan`, `grill`                                                                                                                                                                                                                                                            | Conventional heat, fan, grill. Fan is 20 °C lower than conventional                                          |
| Timer kind              | `passive`, `active`                                                                                                                                                                                                                                                                     | Whether the cook is busy meanwhile                                                                           |
| Equipment               | `oven`, `burner`, `mixer`, `grill`, `fridge`, `freezer`                                                                                                                                                                                                                                 | What a step occupies, for the cooking timeline                                                               |
| Pan shape               | `round`, `rect`, `square`                                                                                                                                                                                                                                                               | With `diameterCm`, `widthCm` and `lengthCm`, or `sideCm`                                                     |
| Media kind              | `photo`                                                                                                                                                                                                                                                                                 | Only photos so far                                                                                           |
| Media role              | `gallery`, `source_scan`                                                                                                                                                                                                                                                                | Own picture or photographed cookbook page                                                                    |
| Change kind             | `added`, `removed`, `changed`, `moved`                                                                                                                                                                                                                                                  | Entry of a diff between versions                                                                             |
| Deviation kind          | `quantity_change`, `substitution`, `omission`, `addition`, `step_change`, `time_change`, `temperature_change`, `free_text`                                                                                                                                                              | What was done differently while cooking                                                                      |
| Effort                  | `easy`, `ok`, `hard`                                                                                                                                                                                                                                                                    | How much work cooking was                                                                                    |
| Result                  | `failed`, `ok`, `great`                                                                                                                                                                                                                                                                 | How it turned out                                                                                            |
| Cook again              | `yes`, `maybe`, `no`                                                                                                                                                                                                                                                                    | Whether to cook it again                                                                                     |
| Verdict                 | `loved`, `liked`, `neutral`, `disliked`                                                                                                                                                                                                                                                 | Heart, thumb up, ate along, thumb down                                                                       |
| Timer state             | `running`, `paused`, `finished`, `dismissed`                                                                                                                                                                                                                                            | State of a kitchen timer                                                                                     |
| Meal slot               | `breakfast`, `lunch`, `dinner`, `snack`, `custom`                                                                                                                                                                                                                                       | Meal of the day                                                                                              |
| Perishability           | `low`, `medium`, `high`                                                                                                                                                                                                                                                                 | How fast an ingredient spoils                                                                                |
| Pantry location         | `fridge`, `freezer`, `pantry`                                                                                                                                                                                                                                                           | Where something is kept                                                                                      |

## 5. A complete example

Korvapuusti with two variants and three versions: two of the original (the second added milk) and one vegan version that branched off the second. It has a translation into English, two categories, one picture in the gallery and one cook log with a deviation and a verdict. Rows are grouped by table and leave out the sync columns. A test checks this example against the model, so it stays current.

```json
{
  "recipes": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000010",
      "libraryId": "0193e1a0-0000-7000-8000-000000000003",
      "createdByUserId": "0193e1a0-0000-7000-8000-000000000001",
      "titleCache": "Korvapuusti",
      "originalLanguage": "de",
      "coverMediaId": "0193e1a0-0000-7000-8000-000000000040",
      "tags": [],
      "sourceName": "Oma",
      "origin": "user",
      "aiModel": null,
      "aiTask": null,
      "authors": [],
      "forkedFromRecipeId": null,
      "forkedFromVersionId": null,
      "defaultVariantId": "0193e1a0-0000-7000-8000-000000000011",
      "collectionSlug": null,
      "archivedAt": null
    }
  ],
  "recipeVariants": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000011",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "name": "Original",
      "description": "",
      "dietTags": [],
      "excludedIngredients": [],
      "forkedFromVersionId": null,
      "bestVersionId": null,
      "sortOrder": 0
    },
    {
      "id": "0193e1a0-0000-7000-8000-000000000012",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "name": "Vegan",
      "description": "Mit Haferdrink und Margarine.",
      "dietTags": ["vegan"],
      "excludedIngredients": [],
      "forkedFromVersionId": "0193e1a0-0000-7000-8000-000000000021",
      "bestVersionId": null,
      "sortOrder": 1
    }
  ],
  "recipeVersions": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000020",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "variantId": "0193e1a0-0000-7000-8000-000000000011",
      "parentVersionId": null,
      "number": 1,
      "isMinor": false,
      "language": "de",
      "title": "Korvapuusti",
      "description": "Finnische Zimtschnecken mit viel Kardamom.",
      "servings": 12,
      "yieldText": "Stück",
      "difficulty": "medium",
      "times": {
        "prepMin": 40,
        "activeMin": 20,
        "passiveMin": 70,
        "totalMin": 130
      },
      "pan": null,
      "ingredientGroups": [
        {
          "name": "Teig",
          "items": [
            {
              "id": "l-milk",
              "quantity": 250,
              "unit": "ml",
              "ingredientId": null,
              "displayName": "Milch",
              "preparation": "lauwarm",
              "optional": false,
              "note": null
            },
            {
              "id": "l-flour",
              "quantity": 500,
              "unit": "g",
              "ingredientId": null,
              "displayName": "Weizenmehl",
              "preparation": null,
              "optional": false,
              "note": null
            },
            {
              "id": "l-butter",
              "quantity": 75,
              "unit": "g",
              "ingredientId": null,
              "displayName": "Butter",
              "preparation": "weich",
              "optional": false,
              "note": null
            }
          ]
        },
        {
          "name": "Füllung",
          "items": [
            {
              "id": "l-cinnamon",
              "quantity": {
                "min": 1,
                "max": 2
              },
              "unit": "tbsp",
              "ingredientId": null,
              "displayName": "Zimt",
              "preparation": null,
              "optional": false,
              "note": null
            }
          ]
        }
      ],
      "steps": [
        {
          "id": "s-knead",
          "text": "Alles 10 Minuten kneten und 45 bis 60 Minuten gehen lassen.",
          "ingredientLineIds": ["l-milk", "l-flour", "l-butter"],
          "mediaIds": [],
          "timers": [
            {
              "id": "t-knead",
              "label": "Kneten",
              "durationSec": 600,
              "maxDurationSec": null,
              "kind": "active"
            },
            {
              "id": "t-rise",
              "label": "Gehen",
              "durationSec": 2700,
              "maxDurationSec": 3600,
              "kind": "passive"
            }
          ],
          "temperature": null,
          "dependsOnStepIds": null,
          "canHoldMin": 30,
          "equipment": []
        },
        {
          "id": "s-bake",
          "text": "Füllen, aufrollen und bei 225 °C Ober-/Unterhitze 12 Minuten backen.",
          "ingredientLineIds": ["l-cinnamon"],
          "mediaIds": [],
          "timers": [
            {
              "id": "t-bake",
              "label": "Backen",
              "durationSec": 720,
              "maxDurationSec": null,
              "kind": "passive"
            }
          ],
          "temperature": {
            "value": 225,
            "unit": "C",
            "ovenMode": "top_bottom"
          },
          "dependsOnStepIds": ["s-knead"],
          "canHoldMin": null,
          "equipment": ["oven"]
        }
      ],
      "notes": "",
      "source": {
        "kind": "manual",
        "url": null,
        "mediaIds": [],
        "attribution": null
      },
      "origin": "user",
      "aiModel": null,
      "aiTask": null,
      "changeSummary": [],
      "changeNote": null,
      "createdFromSessionId": null,
      "createdByUserId": "0193e1a0-0000-7000-8000-000000000001"
    },
    {
      "id": "0193e1a0-0000-7000-8000-000000000021",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "variantId": "0193e1a0-0000-7000-8000-000000000011",
      "parentVersionId": "0193e1a0-0000-7000-8000-000000000020",
      "number": 2,
      "isMinor": false,
      "language": "de",
      "title": "Korvapuusti",
      "description": "Finnische Zimtschnecken mit viel Kardamom.",
      "servings": 12,
      "yieldText": "Stück",
      "difficulty": "medium",
      "times": {
        "prepMin": 40,
        "activeMin": 20,
        "passiveMin": 70,
        "totalMin": 130
      },
      "pan": null,
      "ingredientGroups": [
        {
          "name": "Teig",
          "items": [
            {
              "id": "l-milk",
              "quantity": 280,
              "unit": "ml",
              "ingredientId": null,
              "displayName": "Milch",
              "preparation": "lauwarm",
              "optional": false,
              "note": null
            },
            {
              "id": "l-flour",
              "quantity": 500,
              "unit": "g",
              "ingredientId": null,
              "displayName": "Weizenmehl",
              "preparation": null,
              "optional": false,
              "note": null
            },
            {
              "id": "l-butter",
              "quantity": 75,
              "unit": "g",
              "ingredientId": null,
              "displayName": "Butter",
              "preparation": "weich",
              "optional": false,
              "note": null
            }
          ]
        },
        {
          "name": "Füllung",
          "items": [
            {
              "id": "l-cinnamon",
              "quantity": {
                "min": 1,
                "max": 2
              },
              "unit": "tbsp",
              "ingredientId": null,
              "displayName": "Zimt",
              "preparation": null,
              "optional": false,
              "note": null
            }
          ]
        }
      ],
      "steps": [
        {
          "id": "s-knead",
          "text": "Alles 10 Minuten kneten und 45 bis 60 Minuten gehen lassen.",
          "ingredientLineIds": ["l-milk", "l-flour", "l-butter"],
          "mediaIds": [],
          "timers": [
            {
              "id": "t-knead",
              "label": "Kneten",
              "durationSec": 600,
              "maxDurationSec": null,
              "kind": "active"
            },
            {
              "id": "t-rise",
              "label": "Gehen",
              "durationSec": 2700,
              "maxDurationSec": 3600,
              "kind": "passive"
            }
          ],
          "temperature": null,
          "dependsOnStepIds": null,
          "canHoldMin": 30,
          "equipment": []
        },
        {
          "id": "s-bake",
          "text": "Füllen, aufrollen und bei 225 °C Ober-/Unterhitze 12 Minuten backen.",
          "ingredientLineIds": ["l-cinnamon"],
          "mediaIds": [],
          "timers": [
            {
              "id": "t-bake",
              "label": "Backen",
              "durationSec": 720,
              "maxDurationSec": null,
              "kind": "passive"
            }
          ],
          "temperature": {
            "value": 225,
            "unit": "C",
            "ovenMode": "top_bottom"
          },
          "dependsOnStepIds": ["s-knead"],
          "canHoldMin": null,
          "equipment": ["oven"]
        }
      ],
      "notes": "",
      "source": {
        "kind": "manual",
        "url": null,
        "mediaIds": [],
        "attribution": null
      },
      "origin": "user",
      "aiModel": null,
      "aiTask": null,
      "changeSummary": [
        {
          "target": "ingredient",
          "targetId": "l-milk",
          "kind": "changed",
          "field": "quantity",
          "from": 250,
          "to": 280,
          "reason": null
        }
      ],
      "changeNote": "Teig war etwas trocken",
      "createdFromSessionId": null,
      "createdByUserId": "0193e1a0-0000-7000-8000-000000000001"
    },
    {
      "id": "0193e1a0-0000-7000-8000-000000000022",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "variantId": "0193e1a0-0000-7000-8000-000000000012",
      "parentVersionId": "0193e1a0-0000-7000-8000-000000000021",
      "number": 1,
      "isMinor": false,
      "language": "de",
      "title": "Korvapuusti",
      "description": "Finnische Zimtschnecken mit viel Kardamom.",
      "servings": 12,
      "yieldText": "Stück",
      "difficulty": "medium",
      "times": {
        "prepMin": 40,
        "activeMin": 20,
        "passiveMin": 70,
        "totalMin": 130
      },
      "pan": null,
      "ingredientGroups": [
        {
          "name": "Teig",
          "items": [
            {
              "id": "l-milk",
              "quantity": 280,
              "unit": "ml",
              "ingredientId": null,
              "displayName": "Haferdrink",
              "preparation": "lauwarm",
              "optional": false,
              "note": null
            },
            {
              "id": "l-flour",
              "quantity": 500,
              "unit": "g",
              "ingredientId": null,
              "displayName": "Weizenmehl",
              "preparation": null,
              "optional": false,
              "note": null
            },
            {
              "id": "l-butter",
              "quantity": 80,
              "unit": "g",
              "ingredientId": null,
              "displayName": "Margarine",
              "preparation": "weich",
              "optional": false,
              "note": null
            }
          ]
        },
        {
          "name": "Füllung",
          "items": [
            {
              "id": "l-cinnamon",
              "quantity": {
                "min": 1,
                "max": 2
              },
              "unit": "tbsp",
              "ingredientId": null,
              "displayName": "Zimt",
              "preparation": null,
              "optional": false,
              "note": null
            }
          ]
        }
      ],
      "steps": [
        {
          "id": "s-knead",
          "text": "Alles 10 Minuten kneten und 45 bis 60 Minuten gehen lassen.",
          "ingredientLineIds": ["l-milk", "l-flour", "l-butter"],
          "mediaIds": [],
          "timers": [
            {
              "id": "t-knead",
              "label": "Kneten",
              "durationSec": 600,
              "maxDurationSec": null,
              "kind": "active"
            },
            {
              "id": "t-rise",
              "label": "Gehen",
              "durationSec": 2700,
              "maxDurationSec": 3600,
              "kind": "passive"
            }
          ],
          "temperature": null,
          "dependsOnStepIds": null,
          "canHoldMin": 30,
          "equipment": []
        },
        {
          "id": "s-bake",
          "text": "Füllen, aufrollen und bei 225 °C Ober-/Unterhitze 12 Minuten backen.",
          "ingredientLineIds": ["l-cinnamon"],
          "mediaIds": [],
          "timers": [
            {
              "id": "t-bake",
              "label": "Backen",
              "durationSec": 720,
              "maxDurationSec": null,
              "kind": "passive"
            }
          ],
          "temperature": {
            "value": 225,
            "unit": "C",
            "ovenMode": "top_bottom"
          },
          "dependsOnStepIds": ["s-knead"],
          "canHoldMin": null,
          "equipment": ["oven"]
        }
      ],
      "notes": "",
      "source": {
        "kind": "manual",
        "url": null,
        "mediaIds": [],
        "attribution": null
      },
      "origin": "user",
      "aiModel": null,
      "aiTask": null,
      "changeSummary": [
        {
          "target": "ingredient",
          "targetId": "l-milk",
          "kind": "changed",
          "field": "displayName",
          "from": "Milch",
          "to": "Haferdrink",
          "reason": null
        },
        {
          "target": "ingredient",
          "targetId": "l-butter",
          "kind": "changed",
          "field": "displayName",
          "from": "Butter",
          "to": "Margarine",
          "reason": null
        }
      ],
      "changeNote": null,
      "createdFromSessionId": null,
      "createdByUserId": "0193e1a0-0000-7000-8000-000000000001"
    }
  ],
  "recipeTranslations": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000023",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "versionId": "0193e1a0-0000-7000-8000-000000000021",
      "language": "en",
      "title": "Korvapuusti",
      "description": "Finnish cinnamon buns with plenty of cardamom.",
      "notes": "",
      "yieldText": "pieces",
      "groups": {
        "0": "Dough",
        "1": "Filling"
      },
      "ingredients": {
        "l-milk": {
          "displayName": "milk",
          "preparation": "lukewarm",
          "note": null
        },
        "l-flour": {
          "displayName": "wheat flour",
          "preparation": null,
          "note": null
        },
        "l-butter": {
          "displayName": "butter",
          "preparation": "soft",
          "note": null
        },
        "l-cinnamon": {
          "displayName": "cinnamon",
          "preparation": null,
          "note": null
        }
      },
      "steps": {
        "s-knead": {
          "text": "Knead everything for 10 minutes and let rise for 45 to 60 minutes.",
          "timerLabels": {
            "t-knead": "Knead",
            "t-rise": "Rise"
          }
        },
        "s-bake": {
          "text": "Fill, roll up and bake at 225 °C conventional for 12 minutes.",
          "timerLabels": {
            "t-bake": "Bake"
          }
        }
      },
      "origin": "user",
      "aiModel": null,
      "translatedFromLanguage": "de",
      "createdByUserId": "0193e1a0-0000-7000-8000-000000000001"
    }
  ],
  "variantTranslations": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000024",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "variantId": "0193e1a0-0000-7000-8000-000000000012",
      "language": "en",
      "name": "Vegan",
      "description": "With oat drink and margarine.",
      "origin": "user"
    }
  ],
  "recipeCategories": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000032",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "categoryId": "0193e1a0-0000-7000-8000-000000000030"
    },
    {
      "id": "0193e1a0-0000-7000-8000-000000000033",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "categoryId": "0193e1a0-0000-7000-8000-000000000031"
    }
  ],
  "media": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000040",
      "ownerUserId": "0193e1a0-0000-7000-8000-000000000001",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "kind": "photo",
      "width": 1600,
      "height": 1200,
      "blurhash": "LKO2?U%2Tw=w]~RBVZRi};RPxuwH",
      "takenAt": null,
      "uploadedAt": 1797800000000,
      "copiedFromMediaId": null
    }
  ],
  "recipeMedia": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000041",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "mediaId": "0193e1a0-0000-7000-8000-000000000040",
      "sortOrder": 0,
      "role": "gallery",
      "caption": "Frisch aus dem Ofen",
      "variantId": null,
      "versionId": "0193e1a0-0000-7000-8000-000000000021"
    }
  ],
  "cookSessions": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000050",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "variantId": "0193e1a0-0000-7000-8000-000000000011",
      "versionId": "0193e1a0-0000-7000-8000-000000000021",
      "userId": "0193e1a0-0000-7000-8000-000000000001",
      "householdId": "0193e1a0-0000-7000-8000-000000000002",
      "startedAt": 1797806000000,
      "finishedAt": 1797813200000,
      "activeSeconds": 3600,
      "servings": 12,
      "deviations": [
        {
          "id": "d-1",
          "kind": "quantity_change",
          "targetId": "l-butter",
          "timerId": null,
          "from": {
            "quantity": 75,
            "unit": "g"
          },
          "to": {
            "quantity": 100,
            "unit": "g"
          },
          "note": null
        }
      ],
      "ratingOverall": 5,
      "ratingTaste": 5,
      "effort": "ok",
      "result": "great",
      "cookAgain": "yes",
      "notes": "12 Minuten reichen.",
      "resultingVersionId": null
    }
  ],
  "tasterFeedback": [
    {
      "id": "0193e1a0-0000-7000-8000-000000000051",
      "recipeId": "0193e1a0-0000-7000-8000-000000000010",
      "sessionId": "0193e1a0-0000-7000-8000-000000000050",
      "tasterId": "0193e1a0-0000-7000-8000-000000000060",
      "verdict": "loved",
      "note": null
    }
  ]
}
```

## 6. Migrations

- The model in `packages/contracts/src/model` is the only place where tables and columns are described. Never edit generated SQL or `DATA_MODEL.generated.md` by hand.
- After changing the model, run `pnpm db:generate`. It writes a new numbered migration for Postgres (`apps/server/migrations`) and for SQLite (`apps/app/migrations`, bundled into `migrations.generated.ts`). Commit both.
- The server applies open migrations at start, inside a transaction. Devices apply theirs when the local database opens, counted by `PRAGMA user_version`. After an upgrade a device pulls everything again once, so it receives the values of new columns.
- Migrations only add: new tables, new columns with a default, new indexes. Renaming or removing a column takes two releases, because old app versions keep syncing for a while. Servers accept rows from older apps and fill missing fields with their defaults, devices ignore tables they do not know yet.
- **Every change of the schema updates this file in the same commit.** `pnpm docs:schema` regenerates the reference, and CI fails when it is out of date or when the example above no longer matches the model.

# The Kirja collection

These recipes come with every Kirja server. Everyone on the server can read, cook and plan them. Editing one, adding a variant or saving a cook log puts a copy into the person's own library, so the collection stays the same for everyone.

The recipes are licensed under [CC BY 4.0](LICENSE). The code of Kirja is AGPL-3.0.

## Folders

| Path                   | What it holds                                                |
| ---------------------- | ------------------------------------------------------------ |
| `collection.yaml`      | Key and name of the collection                               |
| `recipes/<slug>.yaml`  | One recipe per file, the file name is its stable key         |
| `images/<slug>/`       | Optional photos of that recipe, in the order of their names  |
| `menus/<slug>.yaml`    | Several recipes served together, for the multi-dish timeline |
| `schema/*.schema.json` | JSON Schemas, generated from `packages/contracts`            |

The schemas give editors with YAML support completion and checks. Each file starts with a `yaml-language-server` line that points to its schema.

## Adding a recipe

1. `pnpm collection:new apfelstrudel` creates `recipes/apfelstrudel.yaml` from a template. Pass the original language as a second word if it is not German, for example `pnpm collection:new pastel-de-nata pt`.
2. Write the structure once: ingredient groups with amounts and units, then the steps with their timers, temperatures, dependencies and equipment. Every ingredient, step and timer gets a short `id` such as `flour` or `knead`. Ids never change once the recipe is published, they are what versions are compared by.
3. Write the texts under `texts.<language>`, one block per language. German and English are required, every other language you add has to be complete. Name every ingredient, step and timer by its id.
4. Run `pnpm collection:validate` until it reports nothing. It checks the schema, the ids, the translations, plausible oven temperatures and whether variants keep the diets they promise.
5. Open a pull request.

Look at `recipes/kaesespaetzle.yaml` for a complete example. A few rules of the format:

- Amounts are metric: `g`, `ml`, `tbsp`, `tsp`, `pinch` and the other unit codes of the schema. Leave the unit out for counts such as 3 eggs, and the amount out for "to taste". Ranges are written as `{ min: 100, max: 150 }`.
- Timers are in minutes, as a number or a range. `kind: active` means the cook is busy, `passive` means waiting.
- Temperatures keep the unit the recipe was written in, the app converts them.
- A step without `depends_on` follows the step before. `depends_on: []` means it can start right away, which lets the timeline run it in parallel. `can_hold_min` says how long its result can wait.
- `variants` change the recipe instead of repeating it: an ingredient or step with a known id replaces it, a new id adds one, and `remove_ingredients` and `remove_steps` take things out. Each variant names itself in every language and lists its `diet_tags`.
- `diet_tags` at the top describe the recipe itself, for example `[vegetarian]`.
- Write each language yourself, in the words a cook in that language would use. Keep steps short. No em dashes, middle dots, arrows, ellipses, emoji or exclamation marks.

## Honest provenance

Every file says who wrote it.

- `origin: human` for recipes a person wrote. List yourself in `authors`, with your GitHub name if you like.
- `origin: ai` for recipes an AI wrote, with the model as the author, for example `{ name: "AI (model-name)" }`.
- `origin: ai_reviewed` when a person cooked or checked an AI recipe and stands behind it. Keep the model and add the person.

The app shows recipes written with AI with a "KI" or "AI" chip.

Only add recipes you have the right to share. Do not copy or closely paraphrase recipes from cookbooks or websites, and do not attribute recipes to real chefs or brands. `source` is only for recipes whose author agreed to share them under CC BY 4.0.

## Your own collection

A server can read more folders than this one. Create a folder with a `collection.yaml` (a new `key` and a `name`) and a `recipes` folder, then add it to `COLLECTION_PATHS`, separated by a comma. The server imports all folders when it starts: new files create recipes, changed files add a version, removed files archive the recipe. Problems in a file are logged and that recipe stays as it was.

`pnpm collection:validate path/to/folder` checks another folder, `pnpm collection:stats` shows what the collection covers compared to the targets of the full Kirja collection.

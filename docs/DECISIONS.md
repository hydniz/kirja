# Decisions

One entry per decision: context, decision, alternatives. Newest at the bottom.

## Answers from the owner

- **Cook logs follow the library.** Logs of recipes in a household library are visible to all members, with the cook's name. Logs of recipes in a personal library are private.
- **Planning a private recipe shows only its title.** Other household members see title, servings and the shopping items, not the recipe. The plan entry offers to copy it into the household library.
- **Three verdict buttons.** Heart, thumbs up, thumbs down, as in the design draft. A taster who ate along without a verdict counts as neutral.
- **Pantry from photos (added by the owner, part of M5).** Photos of the fridge, freezer or cupboard are recognized by AI and shown in a review list before anything changes. At the top the person chooses to add to the pantry or to replace it. Replacing only affects the place that was photographed (fridge, freezer or cupboard), everything elsewhere stays. For every recognized item that is already in the pantry the person chooses per line between replacing the amount (preselected, the photo shows what is there now) and adding to it. Items not in the pantry yet are added. Nothing is written before the person confirms the list.
- **Where a recipe comes from (added by the owner).** The editor gets an optional field for the source of a recipe, for example "Oma" or a book. The library can be filtered by it, so that all recipes from Oma are one tap away.
- **Working time and waiting time (added by the owner).** The recipe page shows the time someone is busy apart from the time the dish only waits, for example while a dough rises. Steps already know whether a timer is active or passive.
- **Swipe gestures (added by the owner).** In the recipe list a swipe opens quick actions. In the shopping list (M5) swiping right checks an item off and swiping left removes it, with undo. Galleries and cook mode steps are swiped anyway.
- **Setup assistant (added by the owner, M8).** A setup script asks for the few values a server needs, writes `.env` with generated secrets and starts Docker. After the first sign-in an assistant in the app leads the owner through server name, registration, household, invites with a QR code for the phone apps and AI.
- **One compose file stays the way to run Kirja.** The owner checks in M8 that it starts from the published image without building.
- **Updates are announced, not installed.** When the admin turns it on, the admin page checks GitHub for new releases and shows what changed with the command to update. Kirja never installs anything by itself.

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

## Built-in categories are written at every start

The server writes the built-in categories with fixed ids when it starts, instead of a SQL migration. New categories in a later release then need no migration, and all servers agree on the ids, which recipe files of the collection refer to.

## The catalog learns from private recipes of the active household

Saving a recipe adds unknown ingredient names to the catalog of the active household, also when the recipe is private. Only the name, aisle and conversions reach the household, not the recipe. Otherwise the shopping list would not know where to find ingredients of private recipes that are planned for everyone.

## The pinned best version follows its corrections

A minor correction of the pinned version moves the pin to the correction. Fixing a typo should not make an older text the best one again.

## Copies keep all versions

Copying a recipe into another library keeps every variant and version, so the history goes along. Copies out of the collection start from the version that was shown, because the history of the collection is not the person's own.

## The outbox sends parents first

Changes are sent in the order of the model (recipes before variants before versions, photos last), not in the order they were made. A photo added before its recipe was saved would otherwise be refused.

## Editing in a translated language

When a recipe is edited in a language it was translated into, the save dialog asks which language stays the original. Either the translation is updated and only amounts and structure change in the original, or the edited language becomes the original and the old one becomes a translation. Nothing is translated automatically.

New variants and drafts by AI also use the language the recipe is read in. A draft changes what steps say, so its version is written in that language: the old original becomes a translation in which the changed lines are missing. Keeping it as the original would leave steps there that no longer fit the ingredients.

## Photos are not part of versions

The gallery belongs to the recipe. A version can say which one a picture shows, but adding a photo creates no version.

## New changes and confirmed changes are told apart

The local database announces new changes separately from the outbox, which also changes when sent rows are confirmed. Sync starts a moment after every new change, also during a running sync, which then runs once more. Before, a change made during a sync waited for the next regular sync, up to a minute.

## Demo data uses the app itself

`pnpm seed:demo` and the browser tests run the data layer of the app in Node, against the public API. The demo pictures are drawn with SVG and turned into photos with sharp, so they belong to nobody else.

## Collection files are YAML with the structure once and texts per language

Amounts, steps, timers and temperatures are written once, the texts once per language and refer to them by short ids. Adding a language then never touches an amount, and the ids give versions stable lines to compare. Variants list only what they change. The JSON Schema is generated from the zod schema in `packages/contracts`, so the importer, `collection:validate` and editors agree.

## The collection is imported at every start

The server compares a SHA-256 of every file with the last import, kept in the server-only table `collection_files`, together with the ids of the variants. A changed file adds versions with a structured diff, a removed file archives its recipe, and a file that cannot be read leaves its recipe as it was. Comparing the content instead of the hash would turn every formatting change of a file into a check of all fields, the hash is enough because unchanged content then adds no version.

## Diets of collection recipes are checked in every language

The ingredient catalog knows German and English names. `collection:validate` checks the diets of a variant against the names in all languages of the file, so a recipe written in Finnish is checked too.

## Changing a collection recipe makes the copy when saving

Editing a collection recipe opens the editor right away and copies the recipe into the default library only when something is saved. Leaving the editor leaves nothing behind. A new variant is created in a copy at once, because it is saved immediately.

## collection:stats joins CI with the full collection

The stats command fails while targets of the full collection are missed, which is true for the starter set. CI runs it from M9 on, `collection:validate` runs from now on.

## The source of a recipe belongs to the recipe

Versions already keep `source.attribution` for the author or book an import names. Where a person got a recipe, such as "Oma", describes the dish and not one text of it, so it is a column `sourceName` on the recipe. Changing it is no new version, like tags. The editor offers the sources already used, so that "Oma" stays one source.

## Working and waiting time are derived when they are missing

The recipe page shows the time someone is busy apart from the waiting time. Times the author gave win. Otherwise the waiting timers of the steps make the waiting time and the rest of the total is work. A split is only shown when both parts are more than zero. Lists keep the stored total, because they do not load steps.

## Swiping uses the responder system of React Native

Gesture handler rows do not start on the web while the row is a pressable link. A `PanResponder` that captures sideways movement takes over from the press on every platform and leaves vertical movement to the list. On the web a capturing click listener drops the click that a mouse sends after a swipe.

## Archive with undo

Archiving sets `archivedAt` and shows a bar with undo for six seconds, the same bar will serve the shopping list. The library switcher shows an archive entry as soon as something is archived, where a swipe restores. Selection offers archive and restore as well, so that nothing depends on a gesture.

## Packages

- `blurhash`: short preview of photos while they load, rendered by expo-image.
- `expo-build-properties`: the only way to allow http on Android without editing generated files.
- `@electric-sql/pglite`: Postgres inside of tests, no container needed.
- `expo-sharing`: share a recipe as a Markdown file on phones. Browsers download it.
- `yaml`: reads collection files on the server and in the scripts. It reports duplicate keys, which JSON parsers of YAML subsets do not.

## Timers are rows, cook drafts stay on the device

Timers live in the synced `timers` table with their end time, so a timer started on the phone rings on the tablet too, and the device that sees a timer due first marks it finished. What cook mode collects (servings, changes, checked ingredients, active time) is kept on the device until the log is saved, because it is unfinished and only interesting to the person cooking. The bell and chime sounds are synthesized for this project and carry no license.

## Changes from cooking are stored at the servings of the version

Cook mode shows amounts scaled to the servings cooked, but a changed amount is converted back to the servings of the version before it is stored. A new version made from the log then fits the recipe as written, and repeated changes from logs with different servings can be compared.

## The recipe page speaks the language of the recipe

A recipe shown in English gets English headings, units and oven modes even when the app is set to German, so that the page reads in one language. A separate i18next instance per recipe language does this; languages the app is not translated into keep the app language.

## Webcam in the browser on computers

Browsers on computers answer the camera input with a file dialog. Where the pointer is fine and `getUserMedia` exists, Kirja shows its own webcam view and takes the picture from it; phones and tablets keep the system camera.

## AI tasks run in a queue in Postgres

Reading a photographed recipe takes up to a minute, longer than a request should stay open behind a proxy. The app starts a task and asks for its state. The queue is a table claimed with `FOR UPDATE SKIP LOCKED` instead of pg-boss: it needs nothing beyond Postgres and runs on PGlite in tests. Tasks are kept for a week. Answers that depend only on their input (nutrition, catalog entries, translations) are reused for the same input and do not count against the daily limit.

## One schema per answer, no length limits in it

Providers that bind an answer to a JSON schema support only part of JSON Schema, length limits are among the parts left out. The answer schemas therefore have no limits; the server checks the answer and asks once more with the validation errors, and the app checks limits when the draft is saved like any other edit. Imported recipes come back as text lines, the same way a person types them into the editor, so the import goes through the same parser and the same review as typing.

## URL import without AI first

Most recipe sites describe their recipe as schema.org data for search engines. Kirja reads that without a model, which is free, fast and exact, and works on servers without AI. Only pages without it go to the model, and only then the task counts against the limit. The page is fetched by the server with its own name lookup that refuses private, loopback, link-local and metadata addresses for every redirect.

## Where AI drafts wait

Imports, variants and suggestions are kept on the device with the id of their task, so the person can leave the screen and find them later: imports in the import list, variants and suggestions as a notice on their recipe. Smaller answers (nutrition, translations, flow of steps, replacements) appear where they were asked for and are gone when the screen closes; the server keeps answers that depend only on their input, so asking again is cheap. Variants and suggestions start only with a connection; imports also wait offline, because photos are taken where there is no network.

## The catalog is described in the background

The spec asks for aisles, conversions and diet flags of new ingredients without a button. One device at a time asks for one entry after the other, at most twenty per start of the app, and writes only into entries that are still blank, so anything a person entered wins.

## Packages

- `@anthropic-ai/sdk`: the official client for Claude, with typed errors and retries. OpenAI and compatible servers need only one HTTP call, which `fetch` covers.

## Imports wait on the device

An import from photos needs the photos on the server first, and the person may close the app in between. Pending imports are therefore kept on the device with their state, and a watcher on every screen hands them to the server once the photos are uploaded and asks for the answer. The draft opens in the normal editor, next to the source, so checking an import is the same as writing a recipe. Turning and cropping a page change only what the model reads; the photo itself stays as taken.

## Products instead of names on the shopping list

"Zwiebel", "Zwiebeln" and "rote Zwiebeln" from three recipes should not always become three lines, and never one wrong line. Every ingredient is looked up in the catalog; what the catalog knows is one product, everything else is its own product by its stemmed name. Amounts are added as grams, milliliters or pieces, and converted between them only where the catalog knows a density or the weight of a piece. Otherwise the list keeps two lines. This is plain code in `packages/core/src/plan`, not AI, so that the list works offline and always adds up the same way.

## The main shopping list has the id of the household

Two phones may create the list at the same time without a connection. With a fixed id both rows are the same one, and the merge of the sync leaves one list instead of two.

## The list shows what to buy, the pantry is subtracted while showing

Items store what the recipes need. What is at home is subtracted when the list is shown, so a change of the pantry counts at once and nothing has to be recalculated. What earlier dishes of the plan need stays reserved for them. An item in the pantry without an amount, such as salt, counts as enough. "Buy anyway" turns this off per item.

## Bought items stay until they are cleared

When the plan changes after shopping, only the difference to what was bought comes back on the list. Clearing the bought items forgets this, a later change of the plan then lists the full amount again. A recipe that is put on the list without a day gets an id of its own in place of a plan entry, so it can be taken off again.

## Leftovers are what the plan does not use

Leftovers for a day are the pantry minus what the dishes planned before that day need, plus what was bought for the plan beyond its need. Things that spoil soon weigh more. Known recipes are ranked by how much of this they use up and how little is missing. AI writes a new recipe only when someone asks for it, and the draft waits in the import list like every other one.

## Photos of the pantry are deleted after the review

They only serve to be read. Once the list is confirmed or discarded, the photos are removed from the server and the device.

## The cook plan stays on the device that made it

A cook plan is what one kitchen does for an evening, like the notes of cook mode. It is kept on the device, with a copy of the steps, so an edited recipe does not change a meal that is on the stove. Its timers are ordinary timers and therefore ring on every device. Half a day after the meal it counts as over.

## The schedule warns, it does not rearrange the kitchen

Steps are placed as late as possible before the meal. When burners or ovens do not suffice, a dish waits too long or the meal gets late, the plan says so and the cook decides, by dragging a step or typing another start. A step that takes longer than planned moves everything that depends on it.

## Steps without a time get five minutes and a mark

A plan needs a duration for every step. Where a recipe gives none, five minutes are assumed and shown as estimated. AI can be asked for better values; they count for this plan only, never overwrite what the recipe or a person says, and are not written into the recipe.

## Menus are rows like recipes

Menus of the collection are synced rows that only the server writes, so they work offline and in both languages without a request.

## Own catalog entries win over built-in ones

The built-in catalog is part of the app and stays read-only, so an update can correct it. A household that disagrees writes an entry of its own. It wins when it has the name of the ingredient, or the name of the built-in entry behind it: an own "Reis" also decides about "Basmatireis". Every entry remembers whether a person or AI described it, and the warnings say so.

## Names are compared without spaces and hyphens

German compounds are written together, apart or with a hyphen. Names are therefore also compared with the spaces taken out. In a search this counts for words of five letters or more, otherwise short words would be found across the border of two others.

## Leftovers on any day

The spec planned leftovers for the weekend with a button on those days. The owner changed this: one button in the plan, any day, any meal. The passages in `docs/SPEC.md` carry a note.

## An export is for a person, not for a server

The export holds what one person can see, as JSON and photos. An import adds rows with ids derived from the old ones, so a second import of the same file finds everything in place. It never changes what exists. Accounts and memberships stay out, a backup of the server needs the database.

## The countdown on Android is a notification, not a service

Android counts a notification down by itself, so no service has to run and drain the battery. The buttons on it are links that open the app: the timer lives in the local database and only the app writes there. The alarm at the end is a separate notification, set as an alarm clock so that battery savers do not delay it.

## Live Activities are left out unless asked for

The packages for them add a second target and an app group to the iOS project. Without `KIRJA_IOS_LIVE_ACTIVITIES=1` neither is part of the app.

## The service worker keeps files, not data

It holds the files of one version and answers with them; a page is asked from the server first and taken from the store when the server is silent for four seconds. Everything under `/api` passes by, since the local database already works offline. A new version waits until the old one is closed, because its files belong together.

## Printing has a page of its own

The recipe for paper is plain HTML next to the app and only visible to the printer. It shows the amounts as chosen on the screen and also answers to the print command of the browser.

## Server settings in the app

Name, registration and the update check can be changed by admins. They live in `server_settings`, a table with one row that is not synced. Empty columns fall back to the environment, so existing installations keep their values. Keys and addresses stay in the environment: a leaked admin session must not be able to read a key or send recipes to another AI server.

## Setup script

`setup.sh` is plain shell, because a machine that only runs Docker has no Node. It changes single lines of `.env` and keeps comments and everything it does not ask about. Secrets are created once, since a new database password would lock Kirja out of its own database. Choices are answered with a number. For AI it lists the addresses of common providers, so that nobody has to look them up; changing the provider forgets the key, because it must not reach another one. The models come from the provider at that moment, since a list in the script would soon be out of date. The script reads them with awk, because nothing else is there before the first start, and falls back to typing the name.

Docker runs through compose. Podman runs through Quadlet, units for systemd that Podman brings along, because compose for Podman is an extra program and its containers do not come back after a restart of the machine. Both use the same volumes, so changing between them keeps the data. A test compares the settings both pass on. The setup never installs Docker or Podman and never uses `sudo`, it prints the command instead.

Https is a Caddy container that only starts on request. It needs one command and no file, and most people who already have a domain at home also have a proxy.

A backup is restored into a second database that then takes the name of the first. A broken file therefore changes nothing.

## Errors say what to do

An error text names what happened and what helps, in words of the person who cooks. The server sends codes and details, such as the seconds to wait, and the app makes the sentence. Codes of AI tasks tell a wrong key, a busy provider, a missing connection and the daily limit apart, because different people can fix them. Changes the server refused are listed with their name and the reason. When storing on the device or drawing a page fails, the app says so and does not stay silent.

## Codes for phones

A code contains a normal https link to the server. A camera opens it without any app, and that page offers to continue in the app through the `kirja://` scheme with the address of the server filled in. Universal links would need a domain known when the app is built. The code is drawn by `uqr`, a package without dependencies, on white in both themes because some cameras do not read inverted codes.

## Look for updates

The server asks the public GitHub API for the latest release, only when an admin turned it on and opens the settings. The answer is kept for twelve hours, a failure for one. Kirja shows the command and does not run it: a container that can replace itself would need access to Docker, and with that to the whole machine.

## Touch areas in the browser

React Native for the web ignores `hitSlop`. `Reach` puts an invisible area of the same size into small controls there.

## A price belongs to the ingredient, not to the pantry

What was paid is kept once per ingredient in the catalog of the household: amount, currency, how much that bought, and the day. A pantry item is gone when it is used up, the price should stay. A receipt with an older date does not replace a newer price. There is no history of prices, nobody asked for one.

## Sums that may be incomplete say so

Price and energy of a dish are added up from the ingredients that are known. When something is missing the number starts with "from" and the ingredients are named, because a sum that silently leaves out the meat would be wrong. Lines without an amount, pinches and water are left out without a word. Ingredients that are only similar to a known one count as missing. Amounts in other currencies are converted, see below.

## Prices keep the currency they were paid in

Everybody chooses a currency, so two people in a household can see the same dish in euros and in francs. The stored price is never changed, only the sum is converted, because yesterday's receipt does not change with today's rate. The rates come from the European Central Bank: free, without a key, about 30 currencies, one list per working day.

The server asks for them, at most every six hours and only when an app has a price in another currency. The bank sees the address of the server and nothing else. `EXCHANGE_RATES=false` turns it off. The app keeps the last rates for times without a connection. When no rate leads to the chosen currency, the currency most ingredients were paid in is shown, which is better than no price.

## Measured values beat guesses

The energy of a photographed product comes from its label when it can be read. Otherwise the model gives a typical value, marked as an estimate in the review and in the recipe. An estimate never replaces a value from a label or one a person typed in.

## Typical energy stays in the built-in catalog

Built-in ingredients have a typical energy, always marked as an estimate. A product carries it next to the value of the household and not in the same field, so nothing that saves an ingredient can store it as if a person had entered it, and an update can correct it.

The numbers are rounded and were written for Kirja from general knowledge, not copied from a database. A sample of twelve was compared with FoodData Central of the US Department of Agriculture, which is in the public domain. They count for the uncooked, edible part. Only beef bones and things nobody eats have none.

## Rough weights are enough for energy

A clove of garlic, a bunch of parsley or a bay leaf used to make the energy of most recipes incomplete, although they hardly count. Cloves, cans and packs now use the known weight of one, bunches, sprigs, leaves and handfuls a rough one, and the result is an estimate. In the collection this raised the recipes with a complete estimate from 26 to 71 of 99. Prices do not use these weights, there they would be wrong too often.

## Fat for frying is only partly eaten

Of the fat something is fried in, 15 percent count for the energy, at most 15 g per serving, because a bigger pot does not make the food fatter. The price counts in full. Fat is taken for frying fat when the recipe says so ("zum Frittieren", "for deep frying"), or when there are at least 45 g per serving and it is heated: its step uses a burner or speaks of frying. In the collection ordinary dishes stay below 30 g, and the oil in a mayonnaise is not heated and counts in full.

## Receipts and the shopping list do not count twice

Checking something off the list already puts it into the pantry. A line of a receipt that belongs to an item checked off in the last three days starts as "already there" and only its price is kept. The person can change that for every line.

## Public links

A link shows one variant in its best version, as it is at that moment. Its address holds 256 random bits, stored as they are, because the app shows the link again and it gives access to nothing but this page. It stops working when it is ended, when the recipe or variant is deleted, and when the person who made it is blocked, leaves the household or may no longer edit the recipe. Every member who may edit the recipe can end it. Recipes of the collection have no link, a copy can have one.

The page is plain HTML from the server without scripts, so there is no way from it into the app or its data. It is not indexed, not cached, and only serves the pictures of the gallery that belong to this recipe. The source is shown, since it credits the author. The recipe is also included as schema.org data, so another Kirja can import it from the link.

## Rows from older apps

Fields that can be empty may be missing in a row. The server keeps the value it has. Without this, an app that was not updated yet could not save ingredients any more, and older exports could not be imported.

## Staples are added once, at the moment they run low

The app adds a staple to the shopping list when its amount falls below the limit, not whenever it is below. Otherwise an item someone removed on purpose would come back every time. A dish that needs a staple which is running low puts its amount on the list without looking at the pantry, because the pantry is being refilled anyway.

## Merged ingredients keep their names

A merge makes the names of one ingredient other names of the one that stays. Recipes find ingredients by name, so none has to be changed and the merge can be taken back. Merging into a built-in ingredient makes an own copy of it.

## Seasons are months for Central Europe

The catalog lists the months in which fruit and vegetables are harvested or come from storage there. A recipe is in season when it has at least one such ingredient and none that is out of season. Other regions would need lists of their own.

## A search in words becomes filters

The answer of the model is not a list of recipes. It only sets the filters that exist, so a person sees what was understood and can change it. Unknown categories and impossible times are dropped. There is no filter for taste, "not spicy" leaves out chili.

## Questions while cooking have no history

The model gets the recipe, the step and the question, and nothing from earlier questions. The app does not store the answer. On the server the question is an AI task like any other and is deleted after seven days. Each question counts as one request of the daily limit.

## Speech recognition

The question can be spoken. Kirja uses the recognition of the phone (`expo-speech-recognition`, MIT) or of the browser (Web Speech API) and never sends audio to its own server. It prefers recognition on the device. Where the device cannot do it, the maker of the browser or system processes the audio, so the app asks once before the first time. The button is missing where there is no recognition, for example in Firefox, and on pages without https. Alternative: a speech model on the server, which would need much more memory than Kirja itself.

The microphone is only opened by the button. The iOS app now asks for microphone and speech recognition, the Android app for the microphone, both on first use.

## An ended session keeps the data, signing out everywhere removes it

Signing out removes everything from a device, also changes that were never sent. An expired session therefore only shows a notice above every page. "Sign out everywhere" is meant for a lost device: the server keeps the ended sessions for a year and answers them with `session_expired` and the detail `forget`. The app then removes the database, photos, notes of dishes on the stove and lists. Only theme, language, server address and the consent for speech recognition stay. A new password or a blocked account end the sessions without removing data, but a later "sign out everywhere" still reaches those devices.

This works when the app is opened and reaches the server. It does not replace locking or erasing a phone.

## Explanations belong to parts of a page

A page wraps the parts worth explaining in a `Spot` with a name, and `tours.ts` lists the steps. A step without its part on the page is left out and stays unread. This way nothing has to track what is new: when the server offers AI, the button appears, and its step is the only unread one. Alternative: a ready-made tour library. Those for the web do not run in the apps, and those for React Native do not know parts that appear later.

What someone has read is in their settings, so it follows them to other devices, and also on the device for servers that do not know the field yet. The settings are now merged field by field. Otherwise reading a step on one device could undo a setting changed on another.

## The server page shows, the machine acts

Backups and updates run on the machine through `kirja.sh`, never through the app, so a stolen admin session cannot start programs. The script writes the time of a backup into the database, and the app only reads it. Problems are counted in memory by kind and start over with the server. The log has the details.

Nightly backups go into a folder of their own. Only there are old ones deleted, so a backup made by hand is safe.

## Windows runs the same scripts in WSL

`install.ps1` only prepares: WSL, Docker Desktop, then `install.sh` inside WSL. A second set of commands in PowerShell would have to repeat backup, restore and update, and would soon differ. Docker Desktop and not Podman in WSL, because Windows puts WSL to sleep when nobody uses it.

## Answers of models are repaired where the mistake is known

`repair.ts` corrects mistakes that real models made although their answer had the right form, such as ids with the brackets of the prompt. Each has a test with the answer that caused it. Anything else stays as it is, a person checks the result anyway.

## Meatless recipes are found by their ingredients

The filters for vegetarian and vegan used to see only what someone had marked, so most own recipes were missing. Now they count when every ingredient is known and none has meat or fish. This does not apply to gluten, lactose and nuts: whoever filters for those may get ill from a gap in the catalog.

## A photo is a recipe until someone joins it

Most people photograph one page per recipe, so every chosen photo starts as a recipe of its own, and pages that belong together are joined by hand. Letting the model decide would cost a request before anything is read, and a wrong guess mixes two recipes.

## The light of an explanation ends where a row ends

A part higher than about half of the screen is only lit at its beginning. The cut used to be at a fixed height and went through photos and texts. Now it is at the end of the last block that fits, measured in the page itself, so no list has to say how high its rows are.

## What other apps share is only filled in

A shared link, text or photo opens the import with everything in place, and a person presses the button. Otherwise any app or page could start AI tasks that cost money. On iOS receiving needs an extension with an app group, which a free account can only sign in some cases, so it is only built with `KIRJA_IOS_SHARE=1`.

## The page in a photo is found without AI

The server compares brightness along the borders of a small copy of the photo. That costs nothing, needs no provider, and a wrong result is only a suggestion for the frame. Where the edges are not clear, the frame starts at the whole photo.

## Saved recipes belong to a person

A bookmark is a row of its own for person and recipe, not a flag on the recipe, because people share recipes but not what they want to try. It does not keep a recipe alive: when access ends, the bookmark shows nothing.

## Sums are only compared when little is missing

A recipe with half of its prices unknown would look cheap. For sorting, a sum counts only when at least three of four ingredients are known. The others come last and the list says so.

## The calendar link is a secret address

Calendar programs cannot sign in, so the address itself is the key: random, one for each person and household, and dead as soon as it is ended or the person leaves. It shows only what every member sees in the plan, without recipes or names of people. The events last the whole day, because a meal such as dinner has no time in Kirja.

## Reminders about food are made on the device

The device knows the pantry anyway. A push service would have to run somewhere and learn what is in the fridge. The price is that reminders are as fresh as the last time Kirja was open, so they are only planned two weeks ahead.

## Nutrients are compared with calories

A plan rarely holds everything a person eats, so a sum per day would always look too low. Kirja asks how much of a nutrient the dishes bring for their calories and compares that with what a day of 2000 kcal should bring: 30 g of fiber, 11 mg of iron, 1000 mg of calcium, and 1.1 g of plant omega 3 or 0.25 g from fish. It speaks only below half of that, for calcium below 40 percent, because milk and cheese are often eaten outside of the plan. For iron the lower value for adults counts, so that nobody is worried too early.

Four nutrients are enough: they are what a plan of dinners can really lack and what other dishes can change. Vitamin D or iodine depend on sun and salt. Dishes with too many unknown ingredients do not count, and when there are many of them nothing is said.

The hint is off by default, names no numbers and is not shown to others in the household. What someone lacks is nobody else's business.

## Tokens are counted, cost is calculated

Every answer of the model adds its tokens to a row for day, person, task and model, also when the answer was useless, because it costs the same. Cost is not stored but calculated from the prices of today: whoever enters a price later also sees what earlier months cost. The price of a provider can change, so older months are an estimate, and the bill of the provider counts.

No provider tells its prices through the API that Kirja uses. For Claude models the listed prices in dollars are known until someone enters others. For everything else the page says that a price is missing and does not guess.

Admins see how much each person used and which tasks used how much, but not which person used which task. A recipe or a question is never part of it. After an account is deleted its numbers stay in the sum without a name, otherwise the limit of the server would grow again.

A limit is checked before a task starts. Up to three tasks of a person can already be waiting then, so it can be passed by a little. Stopping a task halfway would cost money and bring nothing. Months are counted in UTC.

## A forgotten password needs an admin

Kirja sends no mail, because a mail server is one more thing to run and to break. An admin gives the link to the person directly. It is stored as a hash, works once and for a day, and a new one replaces the old one. An admin never sees or chooses the password of someone else.

## A backup only counts after it was restored

A file that exists says little. Every night the new backup is loaded into a database of its own next to the real one, recipes are counted, and the copy is dropped again. Old backups are only removed after that worked, so a series of broken nights cannot push out the last good one.

The second place gets a small mark file when it is set up. When the mark is missing, the disk is probably not mounted, and the copy fails with a message instead of filling the folder below it.

## Messages go through services people already have

Four simple web requests cover ntfy, Gotify, Discord, Slack and what understands them. The address and its key stay in the environment like those of the AI provider: a stolen admin session must not be able to read them or send messages elsewhere. A message says what is wrong, never anything about people or recipes. Each problem is told once until it is over, otherwise nobody reads them any more.

## An expected date is a field of its own

Whether a date was guessed is stored next to it, not only shown. A guess can so be replaced by a date from a photo, moves along when something goes to the freezer, and asks "still there?" instead of saying that food has expired. The periods are short on purpose: an early look costs less than spoiled food. Flour or rice get no date, because a guess of a year helps nobody.

## Barcodes are read without a library

The usual libraries for barcodes are large and read dozens of formats. Food uses EAN-13, EAN-8 and UPC-A, which are simple enough for a small reader of our own with tests. Two lines of a picture have to agree on a number, because one digit in ten passes the check digit by chance. Browsers that can read barcodes themselves do it. The apps have no live camera view, so they take a photo, and the server reads it without storing it.

The server asks Open Food Facts, not the device: the service sees one address for everybody and only the number of the product. What a household entered itself is asked first, and a correction counts from then on.

## PDF files are drawn, not parsed

Many PDF files of recipes are scans without any text, and in the others columns and boxes come out in the wrong order. Pictures of the pages work for both, and turning, cropping and joining are there already. Poppler draws them on the server. It is a separate program, gets a file from anywhere and therefore little memory, limited time and none of the settings of the server. Without Poppler the app does not offer PDF files.

## The evening before is a matter of hours

A dish needs the evening before when its waiting times add up to more than fits between getting up and the meal: one hour for breakfast, three for lunch, six for dinner. Words such as "am Vortag" or "the day before" count as well. Only meat, fish, dairy and bread have to thaw, peas and spinach go into the pan frozen. The rule was tried on the collection: 12 of 99 recipes are found, from soaked beans to sourdough.

## A wish is done when the plan says so

A wish has no state of its own. It is open as long as the dish was neither planned nor cooked after someone asked for it. Taking the dish off the plan again therefore brings the wish back, and two devices cannot disagree about it. The title is stored with the wish, because the recipe may be private to the person who wishes for it.

## Cook mode keeps its progress in the synced data

Progress used to live on the device only. It is now a row that belongs to the person, and the last change counts. A look at a recipe creates nothing, only a first step does. The measured time is noted along with other changes, not every few seconds, otherwise cooking would send hundreds of changes. A device that sees the row disappear leaves cook mode, because the dish was logged elsewhere.

## The way through a store is learned from check marks

Every check mark has a time and a person already, only the store was missing. Marks of one person with less than half an hour between them are one trip. A trip counts when it lasted at least two minutes and touched three aisles, so checking everything off at home teaches nothing. Two aisles change places only when two more trips went the other way round. It stays an offer, because a list that sorts itself is confusing in the middle of shopping.

## How Kirja looks belongs to the device

Text size, contrast, more time and the simple view are stored on the device, not with the account. The same person may read a tablet in the kitchen from afar and a phone up close, and a shared tablet should not change when someone signs in elsewhere. Sizes are scaled in one place, in the text, icon and button components, so no page can forget it.

## The simple view hides and never deletes

It leaves out buttons, not data. Filters and the chosen library are ignored while it is on, because a filter nobody can see would look like missing recipes. Warnings about allergies stay. The tours are off, since they explain what is hidden.

## A code signs in, but only by a tap

Messengers and browsers open links to show a preview. If opening the page used the code up, the person it was made for would find it spent. So the page only offers a button. Whoever holds the code gets the account, therefore it is valid once, for a day, and only for accounts without a password. An owner can never make a code for an account that has its own password, or for one that another person set up.

## Only voices of the device read aloud

Some browsers offer voices that run on a server of their maker. They would receive every step of a recipe. Kirja leaves them out and says that a voice is missing when the device has none of its own.

## The accent can change, red for warnings cannot

Errors, food that runs out and removing used to share the tomato red of the most important button. With a choice of accents that would paint errors green or blue, so they have a color of their own. The accents are a fixed list and not a free choice, because each one is checked for contrast in light, dark and with stronger contrast. The choice belongs to the device like the other options of how Kirja looks.

## Lines between rows are a color that is usually transparent

Rows keep their size and code, only the color of their line is transparent. People who chose stronger contrast see the lines again. Nothing had to be laid out twice for that.

## Hidden row buttons do not take taps

In the editor the buttons of a row are only seen while it is edited or pointed at. Where there is no mouse, a hidden button could be hit by accident and delete an ingredient, so it does not react until it is visible.

## The website is plain files

`site` is served as it is, without a generator. Both languages are written out, because two pages do not justify a build step, and a test compares their structure, files, links and commands. Moving pictures are screenshots of the real app that follow each other, not a video: they stay sharp, weigh less than one megabyte per language and can be stopped. Everything can be read without JavaScript, which also helps search engines and assistants. For those, `install.md` has the commands that ask no questions and says what a person has to decide.

## The comparison says "not found"

Other apps were checked in their guides, websites and open code, not by using each of them for weeks. A plain "no" would claim more than that. The table has a date, names what others do better and links to the place to report mistakes.

## The API for other programs is separate from that of the app

The app talks to `/api`, and its answers change with every version. Other programs get `/api/v1`, described on its own, so the app stays free to change and a script from today keeps working. Both use the same rules for who may see what.

## A key narrows, it never grants

What a key reads is worked out with every request: what its owner sees at that moment, reduced to what was chosen for the key. Leaving a household therefore ends the access at once, and no list of rights can become outdated. Keys have permissions such as `recipes:read` with the action in the name. When writing is added, it gets permissions of its own, and no key of today has them.

## A new password does not end keys

Ending them would silently stop a display in the kitchen that has nothing to do with the password. The documentation says so, and every key can be paused or deleted.

## Unknown parameters are an error

A misspelled filter that is ignored returns everything, which looks right and is wrong. The API says which parameter it does not know.

## No browser pages of others may call the API

Answers carry no permission for other websites, so a key does not end up in the source of a page where everyone can read it. Programs and servers are not affected.

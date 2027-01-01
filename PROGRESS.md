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

- One description of all synced tables, with Postgres and SQLite tables, migrations and validation derived from it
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

**M2b Collection**

- Recipe and menu files in `collection/` with a JSON Schema generated from `packages/contracts`
- `collection:validate` checks schema, ids, translations, plausible temperatures and diets in every language. `collection:new` writes a template, `collection:stats` compares with the targets of the full collection
- The server imports every folder of `COLLECTION_PATHS` at start: new files create recipes, changed files add versions with a diff, removed files archive, pictures become the gallery
- Read-only collection library in the app. Editing or a new variant copies the recipe into the default library when it is saved
- 12 starter recipes (6 German, 6 international, 5 easy, 4 medium, 3 hard, one written in °F, Finnish and Italian originals) and 2 menus
- `collection/README.md` and a section in `CONTRIBUTING.md`
- Fixed on the way: "Beeren" was taken for beer in the ingredient catalog, diet warnings were wrong for berries

**Wishes of the owner for recipes**

- Source of a recipe ("Von Oma") in the editor with suggestions, on the recipe page as a link to the filter, in search and as a filter
- Working and waiting time on the recipe page, from the given times or from the waiting timers of the steps
- Swipe in the recipe list: move and archive, restore in the archive, undo bar, archive and restore in the selection

**M3 Cook mode**

- Timers in core: pause, resume, extend (+1, and +1/+2/+5 near the end), restart, ranges with a soft alert, synced as rows so every device sees them
- Timer dock above the tab bar on phones and in the sidebar on wide screens, manual timers with the last used durations, notifications on the phone, countdown in the browser tab, self-made bell and chime sounds
- Cook mode: screen stays awake, large type, mise en place with notes from last time, one step or all, swipe or arrow keys, amounts in the text, times start named timers, adjust amounts, swap, leave out, change times and temperatures, active time measured
- Cook log, also for dishes cooked without the app: date, servings, stars, effort, result, cook again, notes, photos, tasters with heart, thumbs up and down, quick guests, changes plus free notes; keep the changes as new version or variant with the diff, mark it as best when it was rated higher. Collection recipes are copied first
- Recipe page: Cook and Cooked buttons, a notice when the same change was made several times, measured time next to the stated time

**Owner feedback after M3**

- Editor: buttons to add an ingredient or a step under the lists, a delete button on every row, a button that removes the pan, every field marked as required or optional
- Camera on computers opens the webcam in the app instead of the file dialog
- Recipe page and cook mode in the language of the recipe, including headings, units and oven modes
- Filter "fits for": recipes that match the diets and avoided ingredients of the chosen tasters and that none of them disliked
- The filter "humans only" is now called "hand-written", since imported recipes are written by people too
- Time filter as a slider with two handles and a histogram of how many recipes take how long
- Cook mode: ingredient names in a step keep the large type, the cook log names its rating rows
- The cook log warns before leaving without saving. A timer of a recipe leads back to its step in cook mode. A step timer runs once: tapping it again shows the running one, and its button shows the time left
- The timer card fits the sidebar: the name gets two lines, pause and restart are symbols

**M4 AI**

- Server: providers for Anthropic (official SDK, answers bound to a JSON schema, fallback model when a request is declined by mistake), OpenAI and openai-compatible servers such as Ollama; every answer checked, one retry with the error
- Queue of AI tasks in Postgres, daily limit per user, at most three open tasks, reuse of answers that depend only on the input
- URL import: safe fetching (public addresses only, also after redirects, size and time limits), recipe data of the page read without AI, the model only for pages without it
- Prompts for reading photos, pages and text, variants and improvements with a reason per change, nutrition, catalog entries, replacements and translation
- App: "New" offers writing by hand, recipe from photo, link or text. Photo pages can be turned and cropped. Imports wait for the upload, run in the background, survive a restart and notify when ready
- Imports open in the editor as a draft with the photos or the page next to it (above it on phones), uncertain fields marked "Check", proposed categories offered; without AI, links with recipe data and pasted text still work
- Variants: presets, "lower fat", "kid friendly", taster chips, excluded ingredients and a wish; suggestions from cook logs. Both are reviewed change by change (old struck through, new, reason) and saved as a variant or version with the "AI" chip
- Nutrition per serving estimated as a draft and kept on request; translation fills only missing texts; the editor finds the flow of steps; cook mode suggests replacements; new catalog entries are described in the background without overwriting
- Settings show whether the server offers AI and how much of the daily limit is used.

**M5 Plan, shopping, pantry**

- Core: products and amounts across units, combining recipes into a list, pantry reserved by the plan, difference after a changed plan, leftovers and ranking of recipes
- Week plan with meals, servings, tasters and warnings about diets and dislikes; drag between days, copy a week, repeat a dish; month view; planning from the recipe page and with a swipe in the library
- Shopping list by aisle and store, swipe right checks off and left removes, undo, amounts really bought, own lists, purchases go to the pantry, refresh every few seconds while open. A recipe can go on the list without a day
- Pantry by place with amounts, best before and opened dates, hints for what to use up, "What to cook" ranked by what is at home, deduction after cooking in the cook log
- Pantry from photos: AI reads photos of the fridge, freezer or cupboard, a person checks the list, chooses to add or replace, per item too, and only then it is written
- Leftovers for the weekend: what the plan leaves over, five fitting recipes with what is missing, or a new recipe drafted by AI
- Total time in the editor follows its parts; recipes follow a change of the app language
- `pnpm seed:demo` has a week plan, a list and a pantry

**M6 Cook plan for several dishes**

- Core: scheduler that counts back from the time of the meal, with work and waiting per step, order of steps, burners, ovens, number of cooks, keeping warm, chosen starts and the real progress
- Cook plan: dishes from the week plan, the library, a recipe or a menu of the collection, time of the meal, "Start now"; one line of time with done, running and coming steps, the next thing to do as one button, pause, drag or type another start, warnings when something does not fit
- Steps without a time are marked as estimated; on request AI fills only what the recipe leaves open
- Notifications for timers and for the start of every step, scheduled once per device and correct after a restart
- Settings for cooks, burners and ovens

**Owner feedback on plan and pantry**

- Diet warnings open on a tap: which rule, whose rule, what the catalog says about the ingredient and where the entry comes from
- Moving and repeating a dish: one named week at a time with what is planned on each day, several days for repeating, the plan goes along to the new week, undo
- Leftovers on any day and for any meal, one central button in the plan; `docs/SPEC.md` corrected with a note
- Shopping list from the plan: a button on every dish and in its sheet, for whole days in the header
- Pantry: one card per place, a form with name suggestions, amount, unit, place, best before with quick choices and opened
- Cook mode: "Prepare" lists the oven and everything to chop or grate; without such work it shows the ingredients also on wide screens. Browser scrollbars follow the theme
- Ingredient catalog in the settings: own entries to add, change and remove, AI fills the properties as a draft on request, built-in entries are shown read-only and can be replaced by an own one
- Names of ingredients are completed while typing in the editor, pantry, shopping list, search and filters; "Basmati Reis", "Basmati-Reis" and "Basmatireis" are the same everywhere

**More owner feedback**

- Shopping list: a checked item stays in its place for a moment with the amount bought in its own row, instead of a bar over the list. Another tap takes it back
- Amounts without a name, such as "100 g", are read again in the shopping list, the pantry and the catalog
- A click on the open area leads to its first page. An area that was only entered from elsewhere opens with its first page
- History: what was cooked on which day, who ate it, ratings and notes, by month and by person. Dishes that were only planned are listed apart and can be logged with one button. The cook log takes any earlier day
- Planning a second dish for the same breakfast, lunch or dinner says so and does not stop anyone
- Ingredient sections in the editor: an example as placeholder, usual names to pick, and the ingredients below are indented

**M7 Platforms**

- Export of everything a person sees as one zip file with JSON and photos, import on any server, twice without duplicates
- Web: installable, starts offline, keys for search, new recipe, new timer and cook mode, recipes print on paper with the chosen amounts
- New app icon in all sizes, splash screen in light and dark
- Android: a countdown per running timer in the notifications, alarms at the exact time, both with +1, +2 and +5
- iOS: +1, +2 and +5 on the alarm, Live Activity behind `KIRJA_IOS_LIVE_ACTIVITIES=1`, keys on iPad. Generated and bundled, not compiled
- The sound of timers can be chosen in the settings

**M8 Polish and docs**

- `setup.sh` asks for address, port and AI, creates the secrets and starts Docker, in German or English
- `docker-compose.yml` runs a finished image without building, or builds. It now passes the AI settings and the folder of the collection to the server, both were missing. Checked with Podman: `setup.sh` from start to finish with an own build, a finished image without building, settings, restart with the same data
- Setup assistant for the first admin: server name, registration, kitchen, phones and invites with a code to scan, AI. The same later under Settings, Server admin
- Notice about new releases, off until an admin turns it on. Kirja installs nothing
- An address without https in the browser says what is missing and opens the app instead
- Accessibility: touch areas of 44 points in the browser too, labels that wrap with large system text, errors are read out
- The recipe list draws only the rows that changed; loading 500 recipes from the local database takes about 25 ms, filtering about 1 ms (measured in Node)
- New variants and AI drafts use the language the recipe is read in
- README in English and German with features and all settings.

**M9 Collection and final check**

- 99 recipes (44 easy, 32 medium, 23 hard) and 9 menus. `collection:stats` meets all targets and runs in CI. Every menu was planned with one cook, four burners and one oven without a conflict
- Pantry: photos can also be read from the form for a new entry and go to the place chosen there
- One complete run of all tests, every screen looked at in all sizes, colors and both languages, new screenshots
- Found and fixed in that run: the pantry photos ignored the place chosen in the form, labels of the minutes overlapped on phones, the header of the cook plan was cut off on phones, "6 Ei" instead of "6 Eier" for leftovers, kinds of rice, stock and starch that the catalog took for one another
- The notes for M4 claimed tests that did not exist. They exist now, for reading pages, the task queue with limits, OpenAI-compatible servers, pasted text, proposed changes, timers, changes while cooking and the cook plan. They found that the protection against private addresses refused every IPv4 address, so the import from a link failed for most websites, and that yields such as "4-6 servings" and characters such as `&amp;` in steps were read wrongly
- The screenshot tour also checks that every control has a name for screen readers
- A list of 500 recipes in Chrome at phone size, with the processor slowed down four times: opens in 1.8 seconds, searches in half a second, scrolls at about 60 frames per second

**After M9: extras chosen by the owner**

- Receipts: photos of a receipt become a list with amounts, prices and places, checked by a person before it goes into the pantry
- Photos of the pantry also bring the energy of the products, from the label or as a marked estimate
- Price and energy in the recipe, calculated from the ingredients, and the price in the planner. Missing ingredients are named and can be filled in by hand, also without AI
- Typical energy for the built-in ingredients, so that recipes show an estimate without AI and without typing. 71 of the 99 recipes of the collection are complete with it. Fat for frying counts only in part
- Public link for a variant of a recipe, with a page from the server that needs no account
- Rows from apps and exports that do not know the new fields yet are accepted
- Tested: calculation, store, server and one browser run each for receipts and links, with made-up answers instead of a model. The full test round was not repeated

**More extras chosen by the owner**

- Without AI: staples that go on the shopping list by themselves, a look through the pantry, cost of the planned week, filter for what is in season
- With AI, always checked by a person: gaps and mistakes in a recipe, duplicate ingredients, energy and nutrients from photos of a package. Missing energy of own ingredients is estimated in the background and marked
- With AI: a sentence in the search field becomes filters, a question about the current step in cook mode, typed or spoken
- Tested: all unit and server tests, and one browser run for each new part at phone size, with made-up answers instead of a model. Not tested: a real model, speech on a phone, the whole browser round
- An expired session is shown on every page with a button to sign in. "Sign out everywhere" also removes the data from the other devices. Signing out now clears notes of dishes on the stove and lists of open AI tasks too, they used to stay. Tested with the server, the sync and two browser runs
- Errors say what happened and what helps: how long to wait, what is wrong with AI, why a photo or a change was refused. Pages that need the server have a button to try again, a page that crashes explains itself. Repeating an import with a refused photo works now. Tested with the server, the sync and four browser runs
- Installing: `install.sh`, `setup.sh` and `kirja.sh` for Docker and Podman, optional https, guides in German and English. Tested for real with Podman, through systemd and through compose: setup, backup, restore after losing the data, update, stop, start, remove and changing between the two. Not tested: Docker itself, a certificate for a real domain, macOS, Windows
- Explanations: every page explains itself when it is opened for the first time and darkens the rest. Steps about AI wait until the server offers it. A help page shows them again, turns them off and answers common questions
- Maintenance: the server page shows space, size, problems and the last backup, and tests the AI model. `./kirja.sh schedule` makes a backup every night. The hint for updates now names `./kirja.sh update`
- Tested: tour, help and server page in the browser, the browser tests for accounts, sessions and the server again, the server settings, and the backup commands with an imitated crontab and Podman. Not tested: the complete browser round, phones, a real model, a real night with cron
- The explanations look calmer: an outline around the part, a card with a pointer next to it, dots and fewer buttons
- Installing on Mac, Linux and Windows: the setup offers to install Docker Desktop or Podman, `install.ps1` does the same on Windows and adds the command `kirja`. Nightly backups there use the task scheduler. Tested with imitated programs, not on a Mac or on Windows
- AI with a real model for the first time. Found and fixed: ids with brackets made corrections disappear, a sentence stayed in the search field and hid every recipe, steps were counted twice, receipts listed the deposit and English names, frozen food went into the fridge
- Vegetarian and vegan are found by the ingredients, also when nobody marked the recipe
- Several recipes from photos at once: each photo is a recipe until pages are joined, all are read with one button
- Buttons for AI show that they work, what came of it, or why it failed and how to try again
- The outline of an explanation ends between two rows and no longer cuts through photos or texts. The browser test checks this on every explained page, on a phone and on a wide screen
- Days in a calendar name the meal of each planned dish
- Prices: the form says what a price refers to and what a kilo costs then. A currency for each person, prices in others are converted with the rates of the European Central Bank
- The list counts waiting times like the recipe page, and says how many recipes a filter by time leaves out because they have none
- Unit and currency are chosen in a dropdown instead of a block of buttons, also with the keyboard
- Tested: unit and server tests of the changed parts, and the browser tests for explanations, AI buttons, import, pantry and prices. With a real model: three drawn recipe photos at once and the flow of a recipe. Not tested: phones, the complete browser round
- Pages of an import, a receipt or a pantry photo open on the whole screen. Cropping there replaces the old way of drawing a frame, which scrolled the dialog on phones. Tried with touch events in the browser, not on a phone
- Photos open large and can be enlarged. The page in a photo is found by its edges. The search is emptied with one tap, a deleted recipe comes back with undo
- Links, texts and photos can be shared to Kirja, several links are read at once, pictures can be pasted, and a recipe one already has is noticed
- Recipes can be saved for later, organized several at once and sorted by time, price and calories
- The shopping list can be sent or printed, the plan shows up in a calendar through a private link, and a device can remind of what expires
- The plan shows the calories of a day per person. Whoever wants to is told when the planned dishes bring little omega 3, fiber, iron or calcium for weeks
- Tested: unit and server tests of the new parts, their browser tests at phone size, and the browser tests for recipes, cooking and care of the catalog. Not tested: phones, the native apps, the complete browser round
- Admins see the tokens and the estimated cost of AI by task, person and model, enter the prices of their provider and set monthly limits for each person and the whole server. Tested with the server and one browser run, with made-up answers
- The repository is hydniz/kirja on GitHub. The installers, the guides and the examples use it, the README and the help page name the creator
- Admins hand out a link for a forgotten password, backups are restored for a test every night and copied to a second place, and problems are reported through ntfy, Gotify, Discord or Slack. A report sums up each month
- Things in the pantry get an expected date. Photos of groceries and of the pantry bring the dates printed on packages, and packages can be scanned
- The plan says what has to begin the evening before, a device can remind of it. Recipes are read from PDF files
- Tested: unit, server and script tests of the new parts, their browser tests at phone size, scanning with a filmed barcode in Chrome. Not tested: a real ntfy, Gotify, Discord or Slack, a second place over ssh, the scripts with a running Postgres container, the image with the PDF programs, phones, the native apps, the complete browser round
- The settings are sorted by topic, each with its own page, and stay next to the open page on wide screens. The server page is a list that says how each part is going. A question mark explains a setting in place, explanations and help page follow the new order
- Tested: the browser tests that touch the settings, in German and English, at phone size and on a wide screen. Not tested: phones, the native apps, the complete browser round
- A tap on an amount scales a recipe by what is there of one ingredient. A search without a match shows what is spelled alike. The screen stays on for recipes and the shopping list
- Items on the shopping list can have a note, and the list offers to follow the way people really take through the store
- Everyone in a household can wish for a dish, wishes stand on top when planning. The week can be printed or sent as text
- Cook mode goes on at the same step on another device. Deleted recipes wait in a trash for 30 days
- Tested: unit and server tests of the new parts, a browser run of each at phone size, and the browser tests for recipes, cooking, search, settings and explanations. Not tested: phones, the native apps, the complete browser round
- Large and very large type, names below icons, stronger contrast and more time without swiping, each for one device. A simple view shows today, the recipes and shopping
- A household owner sets up an account for someone, who scans a code and is signed in without typing. Steps are read aloud, kitchen words are explained, recipes print in large type
- The first setup asks about type size, reminders and AI. The evening reminder and the hint about nutrients are on by default, settings with AI are marked, and each person can turn AI off
- Tested: unit and server tests of the new parts, a browser run of each at phone size, and the browser tests for accounts, server, settings, AI, cooking and explanations. Not tested: phones, the native apps, a real voice, scanning the code with a camera, the complete browser round
- The pages are calmer: one accent button per page, rare actions in menus, space instead of lines between rows. The accent can be chosen. Plan, recipe page, cook mode, cook log, editor and pantry were rebuilt for that
- What to use up soon starts with the time left, dishes that fit are described in text, days and leftovers are chosen with check boxes, aisles in a list
- Tested: the unit tests of the app and the browser tests for recipes, cooking, plan, pantry, search, explanations and the simple view. Not tested: phones, the native apps, the complete browser round
- A round of fixes: the servings of the recipe page reach cook mode and the cook log, planned dishes show the current name of their recipe, dialogs have a close button and can be pulled down, notes survive closing a dialog, looking at an ingredient or timer in cook mode changes nothing, back works after a reload, moving, archiving and copying a week can be undone, wrong numbers in the editor are named
- Tested: the unit tests of plan and history and the browser tests for cooking, everyday use, recipes, pantry, AI, explanations, settings and the simple view
- AI is turned on or off as a whole or in seven groups, such as importing recipes or the pantry from photos, in the settings and folded in the first setup. The server refuses what a person turned off
- Tested: unit and server tests of the groups, the browser tests for accounts, AI and the first setup
- A website in `site`, in English and German: the way of a dish through the app with moving pictures of it, a comparison with Mealie, Tandoor and Paprika that also names what they do better, the installation for each system, and `install.md` and `llms.txt` for assistants. A workflow puts it on GitHub Pages once that is turned on
- The READMEs are short, settings and development have pages of their own in `docs`
- Two timers of a step with the same name run apart, and versions are compared in the language of the reader
- Tested: the website in Chrome at phone, tablet and desktop size, light and dark, without JavaScript and with less motion, tests for its files, links and commands, the browser tests for cooking and recipes. Not tested: other browsers, a screen reader, GitHub Pages
- The setup is answered with numbers, knows the addresses of common AI providers and offers the models the chosen one has
- An API for other programs that only reads: `/api/v1` with 19 addresses, keys that every person limits to kinds of data, households, libraries, a date and IP addresses, and documentation in German and English on the server and in `docs`
- Tested: server tests for every address, limits and keys, a browser run from creating a key to deleting it, the documentation at phone size. Not tested: real smart home programs, the page for keys in the native apps

## Next

Not chosen so far: two-factor login, passkeys, OIDC, S3 storage, importers for other apps, voice commands beyond the question while cooking, images for ARM.

## Environment notes

- Developed on Linux without Xcode: iOS projects are generated but not compiled here.
- Docker commands run through Podman.
- Browser tests with an installed Chrome: `PLAYWRIGHT_CHANNEL=chrome pnpm test:e2e`

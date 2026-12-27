# Kirja

Kirja (Finnish for "book") is a recipe and cooking journal you host yourself. You keep your own dishes, cook them, note how they turned out, and improve them version by version. One server is enough for a household or a few friends, with apps for Android, iOS, iPadOS and the web.

![A recipe next to the list of recipes, in German](docs/screenshots/recipe-desktop-light-de.png)

| Recipe on a phone                                    | Versions of a recipe on a tablet                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| ![Recipe](docs/screenshots/recipe-phone-dark-en.png) | ![Versions](docs/screenshots/versions-tablet-landscape-dark-en.png) |

## What it does

- **Recipes with a history.** Every change becomes a version you can compare and go back to. Variants, such as a vegan one, live next to the original.
- **Cook mode.** One step at a time in large type, with timers that ring on the lock screen. Change an amount while cooking and Kirja remembers it. Start on the phone and go on with the tablet.
- **Cooking journal.** Rate a dish, note who ate it and what you would do differently. The history shows what was on the table on which day.
- **Several dishes at once.** Say when you want to eat, and Kirja works out when to start what, with your burners and ovens in mind.
- **Week plan, shopping and pantry.** A plan turns into a shopping list by aisle, without what is already at home. What you buy goes into the pantry, with a date you can expect. Scan a barcode or take a photo instead of typing.
- **What a dish costs.** Prices and calories of ingredients add up to those of a recipe. What is unknown is named, not hidden.
- **A plan that helps along.** Calories of a day without judgement, the plan in the calendar of your phone, reminders the evening before and before food expires, and a hint when your dishes bring little omega 3 or fiber for weeks. Each can be turned off.
- **Links for others.** A recipe can get a public page that needs no account, until you end the link.
- **People and what they eat.** What everyone at the table does not eat or does not like is checked when you plan.
- **Easy to read.** Large type with names below the icons, stronger contrast, steps read aloud, and a simple view with only today, recipes and shopping. Set up an account for someone who only has to scan a code.
- **Several languages.** A recipe can exist in more than one language, and everyone reads it in theirs. The app itself speaks German and English.
- **Works offline.** Everything is on your device and syncs when there is a connection. Two people can use the same shopping list at once.
- **A collection to start with.** About 100 open recipes and some menus come with the server. They were written by AI and say so.
- **AI only if you want it.** With a key of your own, or a local model, Kirja reads recipes from photos, drafts variants, translates, estimates nutrition, lists what is in the fridge or on a receipt, finds gaps in a recipe and answers a question while you cook. Every draft is checked by a person before it is saved. Without AI these buttons do not appear. Admins see what it costs and can set limits.
- **Your data stays yours.** No telemetry, no accounts elsewhere. Everyone can export all their recipes and photos as one file.

## Quick start

You need a machine with Docker or Podman. This downloads Kirja into the folder `kirja` and starts the setup:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/hydniz/kirja/main/install.sh)"
```

This is for Mac and Linux. On Windows, use PowerShell:

```powershell
irm https://raw.githubusercontent.com/hydniz/kirja/main/install.ps1 | iex
```

With a clone of the code, run `./setup.sh` in its folder instead.

The script asks for the address, the certificate and AI, creates the secrets, writes `.env` and starts Kirja. Pressing Enter each time is enough to try it on `http://localhost:3000`. Create the first account right away. It becomes the admin, and Kirja leads you through the rest: name of the server, who may register, your kitchen, and codes to connect phones and invite others.

Afterwards `./kirja.sh` makes backups, by itself every night if you like, checks and copies them, restores them, updates and shows what is going on.

[Installing Kirja](docs/INSTALL.md) covers Mac, Windows, NAS, Podman, https with a certificate, moving to another machine and what to do when something does not work. [Self-hosting](docs/SELF_HOSTING.md) covers running a server. In a browser Kirja needs https, or `localhost`.

## Apps

There are no apps in the stores yet, you build them yourself. [Building the apps](docs/BUILDING_APPS.md) explains how, and [iOS with a free account](docs/IOS_FREE_ACCOUNT.md) what works without a paid Apple account. Without a build, open Kirja in the browser of the phone and add it to the home screen.

## Configuration

All settings are environment variables in `.env`. [.env.example](.env.example) explains each of them.

| Variable                           | Default                 | Meaning                                                        |
| ---------------------------------- | ----------------------- | -------------------------------------------------------------- |
| `AUTH_SECRET`                      | none, required          | Signs sessions, at least 32 characters                         |
| `POSTGRES_PASSWORD`                | none, required          | Password of the bundled database                               |
| `PUBLIC_URL`                       | `http://localhost:3000` | Address people open Kirja with                                 |
| `PORT`                             | `3000`                  | Port on the host                                               |
| `KIRJA_IMAGE`                      | empty                   | Finished image to run. Empty builds it from this folder        |
| `COMPOSE_PROFILES`                 | empty                   | `https` lets Kirja get a certificate for `PUBLIC_URL`          |
| `TRUST_PROXY`                      | `false`                 | `true` behind a reverse proxy, and only then                   |
| `SERVER_NAME`                      | `Kirja`                 | Name of the server until an admin changes it in the app        |
| `REGISTRATION_MODE`                | `invite`                | `invite`, `open` or `closed` until an admin changes it         |
| `MAX_UPLOAD_MB`                    | `15`                    | Largest photo                                                  |
| `MAX_IMPORT_MB`                    | `2048`                  | Largest file with exported data                                |
| `COLLECTIONS_ENABLED`              | `true`                  | Whether the recipe collection is shown                         |
| `COLLECTION_PATHS`                 | `/app/collection`       | Folders with collections, separated by commas                  |
| `UPDATE_REPOSITORY`                | set in the image        | GitHub repository to look for updates in, as `owner/name`      |
| `EXCHANGE_RATES`                   | `true`                  | Ask the European Central Bank for rates when prices need them  |
| `BARCODE_LOOKUP`                   | `true`                  | Ask Open Food Facts what a scanned barcode is                  |
| `NOTIFY_SERVICE`                   | `ntfy`                  | `ntfy`, `gotify`, `discord` or `slack`, for messages to admins |
| `NOTIFY_URL`                       | empty                   | Address of the topic or webhook                                |
| `NOTIFY_TOKEN`                     | empty                   | Key for ntfy or Gotify, where they need one                    |
| `NOTIFY_LANGUAGE`                  | `en`                    | `de` or `en`                                                   |
| `BACKUP_COPY_TO`                   | empty                   | Second place for backups, set by `./kirja.sh copy`             |
| `AI_PROVIDER`                      | `none`                  | `anthropic`, `openai`, `openai-compatible` or `none`           |
| `AI_API_KEY`                       | empty                   | Key of the provider. It never leaves the server                |
| `AI_BASE_URL`                      | empty                   | Address of a local or compatible model server                  |
| `AI_MODEL`                         | `claude-sonnet-5-5`     | Model for recipes, required for all providers but `anthropic`  |
| `AI_MODEL_FAST`                    | `claude-haiku-5-5`      | Model for small tasks, otherwise `AI_MODEL`                    |
| `AI_MAX_REQUESTS_PER_USER_PER_DAY` | `100`                   | AI tasks per person and day                                    |

Without Docker Compose the server also needs `DATABASE_URL` (Postgres), `MEDIA_ROOT` for photos and `WEB_ROOT` with the built web app.

## Development

Node 26 and pnpm:

```sh
pnpm install
pnpm build:web && pnpm build:server
pnpm lint && pnpm typecheck && pnpm test
```

`pnpm seed:demo` registers a demo account on a running server and fills it with recipes, versions, cook logs, a week plan, a shopping list and a pantry. It uses the public API like a phone would. `KIRJA_URL` (default `http://localhost:3000`), `DEMO_EMAIL`, `DEMO_PASSWORD` and `DEMO_LANGUAGE` (`de` or `en`) change the defaults, a password is generated when none is given. The server has to allow registration. Never run it against a server people use.

| Folder               | Content                                   |
| -------------------- | ----------------------------------------- |
| `apps/app`           | Expo app for iOS, iPadOS, Android and web |
| `apps/server`        | API server                                |
| `packages/core`      | Domain logic without I/O                  |
| `packages/contracts` | Schemas shared by app and server          |
| `collection`         | Open recipe collection                    |

[Data model](docs/DATA_MODEL.md), [sync](docs/SYNC.md), [decisions](docs/DECISIONS.md) and [known issues](docs/KNOWN_ISSUES.md) explain how it works inside. [Contributing](CONTRIBUTING.md) also covers recipes for the collection.

## Credits

Kirja was created by [hydniz](https://github.com/hydniz). The code lives at [github.com/hydniz/kirja](https://github.com/hydniz/kirja).

## License

Copyright (C) 2026 hydniz. Code: AGPL-3.0. Recipe collection: CC BY 4.0.

Deutsche Fassung: [README.de.md](README.de.md)

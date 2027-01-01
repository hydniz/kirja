# Self-hosting Kirja

[Installing Kirja](INSTALL.md) leads from an empty machine to a running server. This page is about what comes after.

The server refuses to start with a missing, short or example secret and prints what is wrong: `./kirja.sh logs`.

Commands here are written for Docker. With Podman and systemd the containers are called `kirja` and `kirja-postgres`, and `./kirja.sh` does the same for both.

## Finished image or own build

`docker-compose.yml` does both. With `KIRJA_IMAGE=ghcr.io/hydniz/kirja:latest` in `.env`, `docker compose pull app` downloads that image and `docker compose up -d` runs it without building anything. While it is empty, `docker compose up -d --build` makes the image from the folder. `setup.sh` fills it in when the code was cloned from GitHub, and falls back to building when there is no image to download. Images are made for 64-bit Intel and AMD machines. On ARM, such as a Raspberry Pi, build it.

With a finished image, the machine needs no source code: `docker-compose.yml` alone is enough by hand. The scripts need `setup.sh`, `kirja.sh`, `.env.example` and the folder `docker` next to it.

## Reverse proxy

Kirja can get a certificate itself: `COMPOSE_PROFILES=https` adds a container with Caddy for the address in `PUBLIC_URL`. `setup.sh` sets this when you want it, together with `PORT=127.0.0.1:3000`, so that nobody can go around https.

With a proxy of your own, let it terminate HTTPS. Set `PUBLIC_URL=https://kirja.example.com` and `TRUST_PROXY=true`. Examples for Caddy, nginx and Traefik are in `docker/examples`.

Set `TRUST_PROXY` only when a proxy is really in front. Otherwise clients can fake their address and get around rate limits.

The browser version needs HTTPS or `localhost`. Browsers disable the local database on plain HTTP addresses. The phone apps work without HTTPS and warn when the address is outside the home network.

## Name, registration and phones

Admins find these in the app under Settings, Server admin. `SERVER_NAME` and `REGISTRATION_MODE` count until something is changed there.

The page also shows a code for phones. Scanned with the camera, it opens Kirja in the browser, and from there in the app if it is installed. Invites have a code of the same kind. Codes contain `PUBLIC_URL`, so that has to be an address the phones can reach.

## Only over a VPN

Nothing in Kirja needs a public address. Give the server a name inside your VPN, set it as `PUBLIC_URL`, and use a certificate your devices trust.

## Recipe collection

At every start the server reads the collection in the image and shows it to every user as a read-only library. `COLLECTION_PATHS` adds own collections, each a folder with a `collection.yaml` (see `collection/README.md`). Mount the folder into the container and list its path. `COLLECTIONS_ENABLED=false` turns the import off, recipes imported before stay.

## AI

Without AI Kirja is complete; recipes still come in from links with recipe data and from pasted text. With AI it also reads photographed cookbook pages, drafts variants and suggestions, estimates nutrition, translates and sorts new ingredients into aisles. Every answer is a draft a person checks first.

- Claude: `AI_PROVIDER=anthropic` and `AI_API_KEY`. The models default to `claude-sonnet-5-5` and `claude-haiku-5-5` for small tasks.
- OpenAI: `AI_PROVIDER=openai`, `AI_API_KEY` and `AI_MODEL`, a model that reads images for photo imports.
- A local model, for example with Ollama: `AI_PROVIDER=openai-compatible`, `AI_BASE_URL` and `AI_MODEL`. No key needed. For Ollama on the same machine, `./setup.sh ai` enters the address that leads out of the container. Ollama has to run with `OLLAMA_HOST=0.0.0.0` for that, except on macOS and Windows; close port 11434 to others in the firewall, since Ollama asks for no password. Small local models read photos less reliably.

`AI_MAX_REQUESTS_PER_USER_PER_DAY` limits the tasks per person, 100 by default. Limits per month, in money or tokens, for each person and for the whole server, are set in the app under Server, AI usage and limits. That page also shows which tasks, people and models used how many tokens and estimates the cost from the prices an admin enters. Answers that depend only on their input, such as nutrition, are reused and not counted. `./setup.sh ai` asks for these values and restarts Kirja. The key stays on the server; recipes and photos go to the provider only when someone starts a task.

Other providers with the same interface work with `openai-compatible` too. `./setup.sh ai` knows the addresses of OpenRouter, Google Gemini, Mistral, Scaleway, IONOS and OVHcloud and takes any other. With the key it gets the list of models from the provider to choose from, without those that cannot read pictures as far as the provider says so. Any other name can be typed in. Kirja was tested with Scaleway and `AI_MODEL=mistral-medium-3.5-128b`, the others were not tried with a key. The model has to understand pictures. The button "Test AI" in the server administration tells whether key and model work.

## Backups

`./kirja.sh backup` writes the database, the photos and `.env` into a new folder below `backups`, while Kirja keeps running. `./kirja.sh backup /mnt/backups` puts it elsewhere. `./kirja.sh restore <folder>` first saves the current state, then loads the backup next to the current database and only switches when that worked. Photos that are newer than the backup stay on the disk.

`./kirja.sh schedule` makes a backup every night and keeps the last 14, `./kirja.sh schedule off` ends it. Each one is restored into the database `kirja_check` for a test, which needs as much free space as the real one for a moment. Only after a good one are older ones removed. `./kirja.sh check <folder>` does the same by hand.

`./kirja.sh copy <folder>` or `./kirja.sh copy user@host:folder` sets a second place, which also keeps 14. The file `.kirja-backups` marks it: when it is missing, for example because a disk is not mounted, nothing is copied and you are told. The app reminds admins when the last backup is more than three days old. It only knows backups made with `kirja.sh`.

By hand, the two parts are:

```sh
docker compose exec -T postgres pg_dump -U kirja -Fc kirja > kirja.dump
docker compose cp app:/data/media ./media-backup
```

## Public links

A recipe can get a public page under `/share/`. Only people who can reach the server can open it. When Kirja is only available in a VPN, the proxy can publish that one path (and `/assets/` for the typefaces) and keep everything else private.

## API for other programs

Everyone with an account can create keys in the settings, with which other programs read what that person sees, never more. Nothing can be changed with them. `/api/docs` on your server explains it, the same text is in [API.md](API.md). Keys can be limited to addresses, which only works behind a proxy when `TRUST_PROXY=true` is set. Programs need to reach `/api/v1/`, so in a VPN they have to be in it too.

## Moving one person's data

In the settings everyone can export what they see: recipes, plans, lists, pantry, logs and photos, as one zip file. Importing it on another server, or on the same one, adds what is missing and changes nothing that exists. The file is no replacement for a backup, accounts and memberships are not in it.

Imports can be large. `MAX_IMPORT_MB` limits them (2048 by default), and the proxy has to let them through as well, see `docker/examples/nginx.conf`.

## Health

The page for admins in the settings shows free space, the size of the database, the number of photos, the last backup, and what went wrong since the last start: kind, number and time, never contents. The rest is in `./kirja.sh logs`. A button asks the AI model one short question to check key and model. It counts at the provider like any other request and contains no recipes.

## Messages

`./setup.sh messages` sets up ntfy, Gotify, Discord or Slack, also Mattermost and others that take the webhooks of Slack. Kirja looks once an hour and writes when less than 2 GB of the disk are free, the last backup is more than three days old, AI does not answer, or 80 percent of an AI limit are used. `kirja.sh` writes when the backup of a night failed. Each problem is told once. On the first days of a month a short report follows, which admins also find in the app. Nobody writes when the machine itself is off, for that let another machine ask `/api/health`.

## Forgotten passwords

Admins open the person under Settings, Accounts and hand over the link. When no admin can sign in, `./kirja.sh password you@example.com` prints one on the machine, for any account. A link works once and for one day, and all devices of the person have to sign in again.

## PDF files

Recipes are read from PDF files with `pdftoppm` and `pdfinfo` of Poppler, which are part of the image. A server without Docker needs the package `poppler-utils`, otherwise the app does not offer PDF files.

## Upgrades

`./kirja.sh update` makes a backup, gets the newest image or builds it, and starts it. By hand with a finished image:

```sh
docker compose pull app && docker compose up -d
```

With an own build, get the new code and run `docker compose up -d --build`. The database is brought up to date at the start. There is no way back to an older version except through the backup.

Kirja never updates itself. Admins can turn on "Look for updates on GitHub" in the app. While someone looks at the settings, the server then asks GitHub for the latest release, at most twice a day, and shows what changed. GitHub sees the address of the server and nothing else. It is off by default. Own builds need `UPDATE_REPOSITORY` for it.

## Requests to other servers

Kirja contacts others only for these: the address of a recipe someone imports, the AI provider when one is set up, GitHub when an admin turned on the look for updates, the European Central Bank for exchange rates when someone has prices in more than one currency, Open Food Facts when someone scans a package the household does not know, and the service for messages when one is set up. `EXCHANGE_RATES=false` and `BARCODE_LOOKUP=false` turn off the bank and Open Food Facts.

## Podman

`setup.sh` lets systemd run the containers when there is no Docker, see [Podman in detail](INSTALL.md#podman-in-detail). The templates are in `docker/podman`. To build by hand, use `podman build --format docker -f docker/Dockerfile .` so that the health check is kept.

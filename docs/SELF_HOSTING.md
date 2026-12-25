# Self-hosting Kirja

You need a machine with Docker and the compose plugin.

## Quick start

1. Get the code and go into its folder.
2. Run `./setup.sh`. It asks for the address, the port and AI, creates the secrets, writes `.env` and starts Kirja. German or English follows the language of the system.
3. Open the address and create the first account. It becomes the admin, so do this right away. Kirja then leads through the name of the server, registration, the kitchen, phones, invites and AI.

The script can run again: answers from last time are the defaults, secrets are never replaced. `./setup.sh ai` only asks about AI, `./setup.sh --no-start` only writes `.env`.

By hand: copy `.env.example` to `.env`, set `AUTH_SECRET` (`openssl rand -hex 32`) and `POSTGRES_PASSWORD` (`openssl rand -hex 24`), then `docker compose up -d --build`.

The server refuses to start with a missing, short or example secret and prints what is wrong: `docker compose logs app`.

## Finished image or own build

`docker-compose.yml` does both. With `KIRJA_IMAGE=ghcr.io/example/kirja:latest` in `.env`, `docker compose pull app` downloads that image and `docker compose up -d` runs it without building anything. While it is empty, `docker compose up -d --build` makes the image from the folder. `setup.sh` fills it in when the code was cloned from GitHub, and falls back to building when there is no image to download. Images are made for 64-bit Intel and AMD machines. On ARM, such as a Raspberry Pi, build it.

With a finished image, `docker-compose.yml`, `.env.example` and `setup.sh` are the only files the machine needs.

## Reverse proxy

Put Kirja behind a proxy that terminates HTTPS. Set `PUBLIC_URL=https://kirja.example.com` and `TRUST_PROXY=true`. Examples for Caddy, nginx and Traefik are in `docker/examples`.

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
- A local model, for example with Ollama: `AI_PROVIDER=openai-compatible`, `AI_BASE_URL=http://ollama:11434/v1` and `AI_MODEL`. No key needed. Small local models read photos less reliably.

`AI_MAX_REQUESTS_PER_USER_PER_DAY` limits the tasks per person, 100 by default. Answers that depend only on their input, such as nutrition, are reused and not counted. `./setup.sh ai` asks for these values and restarts Kirja. The key stays on the server; recipes and photos go to the provider only when someone starts a task.

## Backups

Two things belong in a backup: the database and the photos.

```sh
docker compose exec -T postgres pg_dump -U kirja -Fc kirja > kirja.dump
docker compose cp app:/data/media ./media-backup
```

To restore the database into an empty installation:

```sh
docker compose exec -T postgres pg_restore -U kirja -d kirja --clean --if-exists < kirja.dump
```

## Public links

A recipe can get a public page under `/share/`. Only people who can reach the server can open it. When Kirja is only available in a VPN, the proxy can publish that one path (and `/assets/` for the typefaces) and keep everything else private.

## Moving one person's data

In the settings everyone can export what they see: recipes, plans, lists, pantry, logs and photos, as one zip file. Importing it on another server, or on the same one, adds what is missing and changes nothing that exists. The file is no replacement for a backup, accounts and memberships are not in it.

Imports can be large. `MAX_IMPORT_MB` limits them (2048 by default), and the proxy has to let them through as well, see `docker/examples/nginx.conf`.

## Upgrades

Back up first. With a finished image:

```sh
docker compose pull app && docker compose up -d
```

With an own build, get the new code and run `docker compose up -d --build`. The database is brought up to date at the start.

Kirja never updates itself. Admins can turn on "Look for updates on GitHub" in the app. While someone looks at the settings, the server then asks GitHub for the latest release, at most twice a day, and shows what changed. GitHub sees the address of the server and nothing else. It is off by default. Own builds need `UPDATE_REPOSITORY` for it.

## Podman

Podman works as well, `setup.sh` uses it when there is no Docker. Build with `podman build --format docker -f docker/Dockerfile .` so that the health check is kept.

# Self-hosting Kirja

You need a machine with Docker and the compose plugin.

## Quick start

1. Get the code and go into its folder.
2. Copy the example configuration: `cp .env.example .env`
3. Set `AUTH_SECRET` (`openssl rand -hex 32`) and `POSTGRES_PASSWORD` (`openssl rand -hex 24`).
4. Start it: `docker compose up -d`
5. Open `http://localhost:3000`.

The server refuses to start with a missing, short or example secret and prints what is wrong: `docker compose logs app`.

## Reverse proxy

Put Kirja behind a proxy that terminates HTTPS. Set `PUBLIC_URL=https://kirja.example.com` and `TRUST_PROXY=true`. Examples for Caddy, nginx and Traefik are in `docker/examples`.

Set `TRUST_PROXY` only when a proxy is really in front. Otherwise clients can fake their address and get around rate limits.

The browser version needs HTTPS or `localhost`. Browsers disable the local database on plain HTTP addresses.

## Only over a VPN

Nothing in Kirja needs a public address. Give the server a name inside your VPN, set it as `PUBLIC_URL`, and use a certificate your devices trust.

## Recipe collection

At every start the server reads the collection in the image and shows it to every user as a read-only library. `COLLECTION_PATHS` adds own collections, each a folder with a `collection.yaml` (see `collection/README.md`). Mount the folder into the container and list its path. `COLLECTIONS_ENABLED=false` turns the import off, recipes imported before stay.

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

## Upgrades

Back up first, then get the new version and run `docker compose up -d --build`.

## Podman

Podman works as well. Build with `podman build --format docker -f docker/Dockerfile .` so that the health check is kept.

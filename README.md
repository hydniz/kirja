# Kirja

Kirja (Finnish for "book") is a recipe and cooking journal you host yourself. You keep your own dishes, cook them, note how they turned out, and improve them version by version. It is made for Android, iOS, iPadOS and the web.

Kirja is in early development. `PROGRESS.md` says what works already.

## Try it

You need Docker.

```sh
cp .env.example .env
# set AUTH_SECRET and POSTGRES_PASSWORD in .env
docker compose up -d
```

Then open `http://localhost:3000`. `docs/SELF_HOSTING.md` covers reverse proxies, backups and upgrades.

## Develop

Node 26 and pnpm:

```sh
pnpm install
pnpm build:web && pnpm build:server
pnpm lint && pnpm typecheck && pnpm test
```

`pnpm seed:demo` registers a demo account on a running server and fills it with eight recipes in German and English, variants, versions, a gallery, cook logs and tasters. It uses the public API like a phone would. `KIRJA_URL` (default `http://localhost:3000`), `DEMO_EMAIL`, `DEMO_PASSWORD` and `DEMO_LANGUAGE` (`de` or `en`) change the defaults, a password is generated when none is given. The server has to allow registration. Never run it against a server people use.

| Folder               | Content                                   |
| -------------------- | ----------------------------------------- |
| `apps/app`           | Expo app for iOS, iPadOS, Android and web |
| `apps/server`        | API server                                |
| `packages/core`      | Domain logic without I/O                  |
| `packages/contracts` | Schemas shared by app and server          |
| `collection`         | Open recipe collection                    |

`docs/BUILDING_APPS.md` explains how to build the mobile apps.

## License

Code: AGPL-3.0. Recipe collection: CC BY 4.0.

Deutsche Fassung: `README.de.md`

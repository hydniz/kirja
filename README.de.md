# Kirja

Kirja (finnisch für „Buch“) ist ein Rezept- und Kochtagebuch, das du selbst hostest. Du sammelst deine Gerichte, kochst sie, hältst fest, wie sie geworden sind, und verbesserst sie Version für Version. Gedacht ist es für Android, iOS, iPadOS und das Web.

Kirja ist in früher Entwicklung. Was schon funktioniert, steht in `PROGRESS.md`.

## Ausprobieren

Du brauchst Docker.

```sh
cp .env.example .env
# AUTH_SECRET und POSTGRES_PASSWORD in .env setzen
docker compose up -d
```

Danach `http://localhost:3000` öffnen. Reverse Proxy, Backups und Updates beschreibt `docs/SELF_HOSTING.md` (englisch).

## Entwickeln

Node 26 und pnpm:

```sh
pnpm install
pnpm build:web && pnpm build:server
pnpm lint && pnpm typecheck && pnpm test
```

Wie du die Apps baust, steht in `docs/BUILDING_APPS.md` (englisch).

## Lizenz

Code: AGPL-3.0. Rezeptsammlung: CC BY 4.0.

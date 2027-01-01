# Development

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
| `site`               | Website, plain files without a build step |

[Data model](DATA_MODEL.md), [sync](SYNC.md), [decisions](DECISIONS.md) and [known issues](KNOWN_ISSUES.md) explain how it works inside. [Contributing](../CONTRIBUTING.md) also covers recipes for the collection.

## The API for other programs

`packages/contracts/src/public-api` describes every address under `/api/v1`: parameters, answer, example and texts in both languages. The routes in `apps/server/src/routes/public-api.ts`, the page at `/api/docs`, the OpenAPI file and [API.md](API.md) all come from it. After a change run `pnpm docs:api`, CI fails when the files are out of date. Only add to `/api/v1`: a field that programs read must not change its meaning or disappear. What the app itself uses under `/api` is private and may change at any time.

## The website

`site` holds the page at <https://hydniz.github.io/kirja/> as it is served, in English and in `de` in German. Both have the same parts in the same order, a test compares them. `install.md` and `llms.txt` are for assistants. `python3 -m http.server -d site` shows the page on this machine.

`pnpm site:pictures` takes the pictures of the app again. The start of `scripts/site-pictures.ts` says which server it needs.

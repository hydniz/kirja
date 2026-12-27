# Contributing

[Development](docs/DEVELOPMENT.md) explains how to start and where things are.

- `pnpm install`, then `pnpm lint && pnpm typecheck && pnpm test` before you open a pull request.
- Domain logic belongs into `packages/core`, without I/O and with tests.
- Every text a person sees goes into both `en.json` and `de.json` in `apps/app/src/i18n`.
- Use Conventional Commits, for example `feat(recipes): add version diff view`.
- Record decisions that are not obvious in `docs/DECISIONS.md`.

Code contributions are licensed under AGPL-3.0.

## Recipes for the collection

Recipes are welcome too, and they need no programming. `collection/README.md` explains the file format, how to check a recipe with `pnpm collection:validate` and how to mark AI involvement honestly. Recipes are licensed under CC BY 4.0, not AGPL-3.0.

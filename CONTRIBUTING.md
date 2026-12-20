# Contributing

- `pnpm install`, then `pnpm lint && pnpm typecheck && pnpm test` before you open a pull request.
- Domain logic belongs into `packages/core`, without I/O and with tests.
- Every text a person sees goes into both `en.json` and `de.json` in `apps/app/src/i18n`.
- Use Conventional Commits, for example `feat(recipes): add version diff view`.
- Record decisions that are not obvious in `docs/DECISIONS.md`.

Code contributions are licensed under AGPL-3.0.

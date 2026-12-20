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

## Next

M1 Accounts, households, sync.

## Environment notes

- Developed on Linux without Xcode: iOS projects are generated but not compiled here.
- Docker commands run through Podman.
- Browser tests with an installed Chrome: `PLAYWRIGHT_CHANNEL=chrome pnpm test:e2e`

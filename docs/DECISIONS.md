# Decisions

One entry per decision: context, decision, alternatives. Newest at the bottom.

## Answers from the owner

- **Cook logs follow the library.** Logs of recipes in a household library are visible to all members, with the cook's name. Logs of recipes in a personal library are private.
- **Planning a private recipe shows only its title.** Other household members see title, servings and the shopping items, not the recipe. The plan entry offers to copy it into the household library.
- **Three verdict buttons.** Heart, thumbs up, thumbs down, as in the design draft. A taster who ate along without a verdict counts as neutral.

## Licenses

Code is AGPL-3.0, the recipe collection is CC BY 4.0. The owner may change both before publishing.

## TypeScript 6.0 instead of 7

typescript-eslint supports versions below 6.1 only, and the Expo SDK 58 template uses 6.0 as well. Alternative: TypeScript 7 without type-aware linting. Revisit when typescript-eslint supports it.

## React Native version comes from the Expo SDK

The versions in `apps/app/package.json` follow the list Expo tests SDK 58 with, not the newest releases on npm.

## Flat node_modules

pnpm runs with `nodeLinker: hoisted`, because native build scripts of React Native libraries look for packages in a flat folder. Alternative: isolated modules, which some native libraries still break with.

## Own icons instead of an icon package

The design draft contains a complete set of line icons. They live in `src/ui/Icon.tsx` and are drawn with react-native-svg. Alternative: Phosphor, which would look different from the draft and adds thousands of files.

## Light accent field is slightly lighter than in the draft

Tomato red on `#F3E1D9` reaches a contrast of 4.27, WCAG AA asks for 4.5. The field is `#F7EAE3` now (4.6), the red is unchanged. In dark mode, buttons in the accent color carry dark text for the same reason.

## Small preferences outside of SQLite on the web

Theme and language must be known before the first render. Native reads them synchronously from the key-value store of expo-sqlite, the web from localStorage.

## Server bundled with esbuild

Workspace packages are plain TypeScript sources. esbuild bundles them into one file, npm packages stay external. Alternative: compile every package separately, which adds build steps without a benefit here.

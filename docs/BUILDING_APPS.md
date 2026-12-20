# Building the apps

Expo Go is not enough, because Kirja uses native modules. Build the app yourself.

## Preparation

Node 26 and pnpm (`corepack enable`), then `pnpm install` in the root folder. The folders `apps/app/ios` and `apps/app/android` are generated and not part of the repository.

## Web

`pnpm build:web` writes the web app to `apps/app/dist`. The server delivers it when `WEB_ROOT` points there. The Docker image does this already.

## Android

You need a JDK 17 or newer and the Android SDK, with `ANDROID_HOME` set.

```sh
cd apps/app
npx expo prebuild --clean -p android
npx expo run:android --device
```

## iOS and iPadOS

You need a Mac with Xcode.

```sh
cd apps/app
npx expo prebuild --clean -p ios
npx expo run:ios --device
```

Without a paid developer account, read `IOS_FREE_ACCOUNT.md` first.

## EAS Build

Optional, needs an Expo account. Run `npx eas-cli build` in `apps/app` and follow the questions. Kirja itself does not depend on it.

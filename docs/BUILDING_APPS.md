# Building the apps

Expo Go is not enough, because Kirja uses native modules. Build the app yourself.

## Preparation

Node 26 and pnpm (`corepack enable`), then `pnpm install` in the root folder. The folders `apps/app/ios` and `apps/app/android` are generated and not part of the repository.

## Web

`pnpm build:web` writes the web app to `apps/app/dist`. The server delivers it when `WEB_ROOT` points there. The Docker image does this already.

Over https the web app can be installed from the menu of the browser. It then starts without a network, because a service worker keeps its files. Data and photos do not go through it.

## Android

You need a JDK 17 or newer and the Android SDK, with `ANDROID_HOME` set.

```sh
cd apps/app
npx expo prebuild --clean -p android
npx expo run:android --device
```

Running timers count down in a notification of their own. The buttons on it open the app, which adds the minutes. After a restart of the phone the alarms are set again by themselves, the countdown comes back when the app is opened.

## iOS and iPadOS

You need a Mac with Xcode.

```sh
cd apps/app
npx expo prebuild --clean -p ios
npx expo run:ios --device
```

Without a paid developer account, read `IOS_FREE_ACCOUNT.md` first. It also explains the countdown on the lock screen (`KIRJA_IOS_LIVE_ACTIVITIES=1`).

## Own native code

`apps/app/native` holds two small modules: `timer-notifications` (Android) and `keyboard` (iPad). `apps/app/ios` and `apps/app/android` are generated from them and from `app.json`, so change those and not the generated folders.

`pnpm icons` draws all sizes of the app icon from `apps/app/assets/icon.svg`.

## EAS Build

Optional, needs an Expo account. Run `npx eas-cli build` in `apps/app` and follow the questions. Kirja itself does not depend on it.

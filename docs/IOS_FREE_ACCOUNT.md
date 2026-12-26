# iOS without a paid developer account

Apple lets you install your own apps with a free Apple ID.

- Open Xcode, add your Apple ID under Settings, Accounts. It creates a personal team.
- Run `npx expo run:ios --device` in `apps/app` and choose the personal team.
- On the device, trust the certificate under Settings, General, VPN and Device Management.

The signature is valid for 7 days. After that the app does not open until you run the command again. Your data stays on the device.

| Feature                         | Free account     | Paid account               |
| ------------------------------- | ---------------- | -------------------------- |
| Local notifications for timers  | yes              | yes                        |
| Remote push                     | no               | yes, Kirja does not use it |
| Countdown on the lock screen    | not verified yet | yes                        |
| Kirja in the share sheet        | not verified yet | yes                        |
| Shortcuts of a keyboard on iPad | yes              | yes                        |
| Signature valid for             | 7 days           | 1 year                     |

## Countdown on the lock screen

Running timers can appear as Live Activities on the lock screen and in the Dynamic Island, with buttons for one, two and five more minutes. This is off by default. Without it timers still ring as local notifications.

```sh
cd apps/app
export KIRJA_IOS_LIVE_ACTIVITIES=1
npx expo prebuild --clean -p ios
npx expo run:ios --device
```

The variable has to be set for both commands. It adds a second target (`app.kirja.widgets`) and an app group (`group.app.kirja`) to the project. With a free account you probably have to change both names and the bundle identifier in `apps/app/app.json` to something of your own, because each name belongs to one team. If Xcode refuses the app group for your personal team, build without the variable.

This part was developed without a Mac: the project is generated and the code is bundled, but nobody has compiled or tried it on a device yet.

## Sharing to Kirja

On Android, Kirja appears in the share menu of other apps without any setting. On an iPhone this needs a share extension, which is off by default:

```sh
cd apps/app
export KIRJA_IOS_SHARE=1
npx expo prebuild --clean -p ios
npx expo run:ios --device
```

It adds the target `app.kirja.expo-sharing-extension` and uses the same app group as the countdown. The same limits of a free account apply, and it was not compiled or tried on a device either.

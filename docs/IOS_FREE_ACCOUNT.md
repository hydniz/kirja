# iOS without a paid developer account

Apple lets you install your own apps with a free Apple ID.

- Open Xcode, add your Apple ID under Settings, Accounts. It creates a personal team.
- Run `npx expo run:ios --device` in `apps/app` and choose the personal team.
- On the device, trust the certificate under Settings, General, VPN and Device Management.

The signature is valid for 7 days. After that the app does not open until you run the command again. Your data stays on the device.

|                     | Free account | Paid account               |
| ------------------- | ------------ | -------------------------- |
| Local notifications | yes          | yes                        |
| Remote push         | no           | yes, Kirja does not use it |
| Signature valid for | 7 days       | 1 year                     |

# Known issues

- The iOS app was never compiled for this release, there was no Mac. The keyboard module for iPad and the Live Activity are therefore untested.
- On iPad a shortcut is found by the place of the key. On keyboards that are neither English nor German, `/` may be on another key.
- Published images exist for amd64 only. On ARM the image has to be built from the code.
- A code for a phone opens the browser first. Opening the app directly would need a fixed domain, which a self-hosted server does not have.
- `docker build` with Podman uses the OCI format by default, which drops the health check. Use `podman build --format docker`.
- `pnpm audit` reports moderate issues in `minimatch` (through `@expo/fingerprint`, a build tool) and `css-what` (through `react-native-svg`, whose part for CSS in SVG files Kirja does not use). An old `esbuild` below `drizzle-kit` only runs on the machine of a developer. None of them handles input from users. They go away with the next Expo and react-native-svg releases. There are no high or critical issues.
- Names, roles and states of all controls were checked in the browser, but nobody listened to the app with VoiceOver or TalkBack yet.
- Everything that uses AI was tested with made-up answers, not with a real AI provider.
- Spoken questions were tested in the browser with an imitated recognition. The part for iOS and Android was not built or tried on a device.
- Pulling a published image and the notice about new releases were not tried against a real repository, because there is none yet.
- A price counts for the amount on the receipt. When a receipt only says "1 pack", recipes in grams cannot use it until someone enters the weight, and the ingredient is listed as missing.
- The energy of a recipe counts everything in the list except most of the fat for frying. Meat that only flavors a broth counts in full, so a ramen shows far too much. How much fat food takes up while frying is a rough guess. The words for frying are known in German and English only, in other languages the burner of the step decides.
- Most of the typical energy values of the built-in ingredients were not compared with a source, only a sample.
- The seasons of fruit and vegetables fit Central Europe only and were not compared with a source.
- "Sign out everywhere" reaches a device only when Kirja is opened there with a connection, and within a year. A device whose session ran out by itself, after 90 days without use, is not reached. Removing the data was tested in the browser, not on a phone.
- The installation was tried on Linux with Podman 4.9, through systemd and with docker-compose 1.29. Docker itself, macOS, Windows and getting a certificate for a real domain were not tried. The download in `install.sh` was tried with a local copy in place of GitHub.
- With `./setup.sh --with compose` on Podman, Kirja does not start again after a restart of the machine. The program `podman-compose` itself was only checked to read the file. Starting by itself through systemd was not tried with a real restart.

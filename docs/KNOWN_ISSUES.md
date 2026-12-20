# Known issues

- `docker build` with Podman uses the OCI format by default, which drops the health check. Use `podman build --format docker`.
- `pnpm audit` reports moderate issues in `minimatch` (through `@expo/fingerprint`, a build tool) and `css-what` (through `react-native-svg`, which only parses the bundled icons). Neither handles input from users. They go away with the next Expo and react-native-svg releases. There are no high or critical issues.

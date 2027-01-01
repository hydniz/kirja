# Kirja

[Website](https://hydniz.github.io/kirja/) | [Install](docs/INSTALL.md) | [Deutsch](README.de.md)

Kirja (Finnish for "book") remembers what you cook and how it turned out. Recipes, week plan, shopping list, pantry and cook mode in one app that runs on your own machine, for a household or a few friends.

![A recipe next to the list of recipes](docs/screenshots/recipe-desktop-light-en.png)

- **Recipes that get better.** Every change becomes a version you can compare and bring back.
- **From plan to table.** The plan becomes a shopping list without what you have, cook mode has timers, and several dishes are ready at the same time.
- **A cook log.** How it was, who ate along and what to change next time.
- **Works offline.** Everything is on the device and syncs later.
- **AI only if you want it.** Nothing of it shows up until you connect a provider or a local model, and you turn it on and off in groups.
- **Your data stays yours.** No telemetry, and one file takes everything along.
- **Open for other programs.** A read-only [API](docs/API.md), with keys that only read what you choose.

## Install

On Linux and Mac, with Docker or Podman:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/hydniz/kirja/main/install.sh)"
```

On Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/hydniz/kirja/main/install.ps1 | iex
```

The script asks for the address, the certificate and AI. To try Kirja on `http://localhost:3000`, press Enter each time. Then create the first account, it becomes the admin.

An assistant can do this too, [site/install.md](site/install.md) is written for it.

## More

| For everyone who runs a server           | For developers                             |
| ---------------------------------------- | ------------------------------------------ |
| [Installing](docs/INSTALL.md)            | [Development](docs/DEVELOPMENT.md)         |
| [Settings](docs/CONFIGURATION.md)        | [Contributing](CONTRIBUTING.md)            |
| [Running a server](docs/SELF_HOSTING.md) | [Building the apps](docs/BUILDING_APPS.md) |
| [Known issues](docs/KNOWN_ISSUES.md)     | [Decisions](docs/DECISIONS.md)             |
| [Security](SECURITY.md)                  | [Recipe collection](collection/README.md)  |
|                                          | [API](docs/API.md)                         |

There are no apps in the stores yet. Open Kirja in the browser of the phone and add it to the home screen, or [build the apps](docs/BUILDING_APPS.md) yourself.

## License

Copyright (C) 2026 [hydniz](https://github.com/hydniz). Code: AGPL-3.0. Recipe collection: CC BY 4.0.

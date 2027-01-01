# Kirja

[Webseite](https://hydniz.github.io/kirja/de/) | [Installieren](docs/INSTALL.de.md) | [English](README.md)

Kirja (finnisch für „Buch“) merkt sich, was ihr kocht und wie es geworden ist. Rezepte, Wochenplan, Einkaufsliste, Vorrat und Kochmodus in einer App, die auf deinem eigenen Rechner läuft, für einen Haushalt oder ein paar Freunde.

![Ein Rezept neben der Liste der Rezepte](docs/screenshots/recipe-desktop-light-de.png)

- **Rezepte, die besser werden.** Jede Änderung wird eine Version, die du vergleichen und zurückholen kannst.
- **Vom Plan auf den Tisch.** Aus dem Plan wird eine Einkaufsliste ohne das, was schon da ist, der Kochmodus hat Timer, und mehrere Gerichte werden gleichzeitig fertig.
- **Ein Kochtagebuch.** Wie es war, wer mitgegessen hat und was du nächstes Mal anders machst.
- **Auch ohne Netz.** Alles liegt auf dem Gerät und wird später abgeglichen.
- **KI nur, wenn du willst.** Bis du einen Anbieter oder ein lokales Modell verbindest, ist nichts davon zu sehen, und du schaltest sie in Gruppen ein und aus.
- **Deine Daten bleiben deine.** Keine Telemetrie, und eine Datei nimmt alles mit.
- **Offen für andere Programme.** Eine [API](docs/API.de.md) zum Lesen, mit Schlüsseln, die nur lesen, was du auswählst.

## Installieren

Unter Linux und auf dem Mac, mit Docker oder Podman:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/hydniz/kirja/main/install.sh)"
```

Unter Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/hydniz/kirja/main/install.ps1 | iex
```

Das Skript fragt nach Adresse, Zertifikat und KI. Zum Ausprobieren auf `http://localhost:3000` reicht jedes Mal Enter. Leg danach das erste Konto an, es wird Admin.

Das kann auch ein KI-Assistent übernehmen, für ihn gibt es [site/install.md](site/install.md) (englisch).

## Mehr

Auf Deutsch gibt es die [Anleitung zur Installation](docs/INSTALL.de.md) und die zur [API](docs/API.de.md), alles andere auf Englisch.

| Für alle, die einen Server betreiben      | Zum Mitentwickeln                      |
| ----------------------------------------- | -------------------------------------- |
| [Installieren](docs/INSTALL.de.md)        | [Entwicklung](docs/DEVELOPMENT.md)     |
| [Einstellungen](docs/CONFIGURATION.md)    | [Mitmachen](CONTRIBUTING.md)           |
| [Betrieb](docs/SELF_HOSTING.md)           | [Apps bauen](docs/BUILDING_APPS.md)    |
| [Bekannte Probleme](docs/KNOWN_ISSUES.md) | [Entscheidungen](docs/DECISIONS.md)    |
| [Sicherheit](SECURITY.md)                 | [Rezeptsammlung](collection/README.md) |
|                                           | [API](docs/API.de.md)                  |

In den Stores gibt es noch keine Apps. Öffne Kirja im Browser des Handys und leg es auf den Startbildschirm, oder [bau die Apps](docs/BUILDING_APPS.md) selbst.

## Lizenz

Copyright (C) 2026 [hydniz](https://github.com/hydniz). Code: AGPL-3.0. Rezeptsammlung: CC BY 4.0.

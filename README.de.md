# Kirja

Kirja (finnisch für „Buch“) ist ein Rezept- und Kochtagebuch, das du selbst hostest. Du sammelst deine Gerichte, kochst sie, hältst fest, wie sie geworden sind, und verbesserst sie Version für Version. Ein Server reicht für einen Haushalt oder ein paar Freunde, dazu gibt es Apps für Android, iOS, iPadOS und das Web.

![Ein Rezept neben der Liste der Rezepte](docs/screenshots/recipe-desktop-light-de.png)

| Rezepte auf dem Handy                                   | Rezept bearbeiten auf dem Tablet                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Rezepte](docs/screenshots/recipes-phone-light-de.png) | ![Bearbeiten](docs/screenshots/editor-tablet-portrait-light-de.png) |

## Was es kann

- **Rezepte mit Geschichte.** Jede Änderung wird eine Version, die du vergleichen und zurückholen kannst. Varianten, etwa eine vegane, stehen neben dem Original.
- **Kochmodus.** Ein Schritt nach dem anderen in großer Schrift, mit Timern, die auch auf dem Sperrbildschirm klingeln. Änderst du beim Kochen eine Menge, merkt sich Kirja das.
- **Kochtagebuch.** Bewerte ein Gericht, halte fest, wer mitgegessen hat und was du nächstes Mal anders machst. Der Verlauf zeigt, was an welchem Tag auf dem Tisch stand.
- **Mehrere Gerichte gleichzeitig.** Du sagst, wann ihr essen wollt, und Kirja rechnet aus, wann was anfängt. Herdplatten und Öfen zählen mit.
- **Wochenplan, Einkauf und Vorrat.** Aus dem Plan wird eine Einkaufsliste nach Regalen, ohne das, was schon da ist. Gekauftes landet im Vorrat.
- **Was ein Gericht kostet.** Aus Preisen und Kalorien der Zutaten werden die des Rezepts. Was fehlt, wird genannt und nicht verschwiegen.
- **Ein Plan, der mitdenkt.** Die Kalorien eines Tages ohne Wertung, der Plan im Kalender deines Handys, eine Erinnerung, bevor etwas abläuft, und auf Wunsch ein Hinweis, wenn in deinen Gerichten wochenlang wenig Omega 3 oder Ballaststoffe stecken.
- **Links für andere.** Ein Rezept kann eine öffentliche Seite bekommen, die kein Konto braucht, bis du den Link beendest.
- **Wer was isst.** Was jemand am Tisch nicht isst oder nicht mag, fällt beim Planen auf.
- **Mehrere Sprachen.** Ein Rezept kann es in mehreren Sprachen geben, und alle lesen es in ihrer. Die App selbst spricht Deutsch und Englisch.
- **Auch ohne Netz.** Alles liegt auf deinem Gerät und wird abgeglichen, sobald eine Verbindung da ist. Zwei Leute können dieselbe Einkaufsliste gleichzeitig benutzen.
- **Eine Sammlung zum Anfangen.** Der Server bringt rund 100 offene Rezepte und einige Menüs mit. Sie sind von KI geschrieben und so gekennzeichnet.
- **KI nur, wenn du willst.** Mit eigenem Schlüssel oder einem lokalen Modell liest Kirja Rezepte aus Fotos, entwirft Varianten, übersetzt, schätzt Nährwerte, liest, was im Kühlschrank liegt oder auf dem Kassenbon steht, findet Lücken in einem Rezept und beantwortet beim Kochen eine Frage. Jeden Entwurf prüft ein Mensch, bevor er gespeichert wird. Ohne KI tauchen diese Knöpfe nicht auf. Admins sehen, was sie kostet, und können Limits setzen.
- **Deine Daten bleiben deine.** Keine Telemetrie, keine fremden Konten. Alle können ihre Rezepte und Fotos als eine Datei exportieren.

## Schnellstart

Du brauchst einen Rechner mit Docker oder Podman. Das hier lädt Kirja in den Ordner `kirja` und startet die Einrichtung:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/hydniz/kirja/main/install.sh)"
```

Das ist für Mac und Linux. Unter Windows geht es in PowerShell:

```powershell
irm https://raw.githubusercontent.com/hydniz/kirja/main/install.ps1 | iex
```

Hast du den Code schon geklont, führ stattdessen in seinem Ordner `./setup.sh` aus.

Das Skript fragt nach Adresse, Zertifikat und KI, erzeugt die Schlüssel, schreibt `.env` und startet Kirja. Zum Ausprobieren auf `http://localhost:3000` reicht jedes Mal Enter. Leg gleich das erste Konto an. Es wird Admin, und Kirja führt dich durch den Rest: Name des Servers, wer sich registrieren darf, deine Küche, dazu Codes, um Handys zu verbinden und andere einzuladen.

Danach macht `./kirja.sh` Backups, spielt sie ein, holt Updates und zeigt, was los ist.

[Kirja installieren](docs/INSTALL.de.md) beschreibt Mac, Windows, NAS, Podman, https mit Zertifikat, den Umzug auf einen anderen Rechner und was hilft, wenn etwas nicht geht. Den Betrieb beschreibt [Self-hosting](docs/SELF_HOSTING.md) (englisch). Im Browser braucht Kirja https oder `localhost`.

## Apps

In den Stores gibt es noch keine Apps, du baust sie selbst. Wie das geht, steht in [Building the apps](docs/BUILDING_APPS.md), und was ohne bezahltes Apple-Konto möglich ist, in [iOS with a free account](docs/IOS_FREE_ACCOUNT.md) (beide englisch). Ohne eigenen Build öffnest du Kirja im Browser des Handys und legst es auf den Startbildschirm.

## Einstellungen

Alle Einstellungen sind Umgebungsvariablen in `.env`. Jede ist in [.env.example](.env.example) erklärt (englisch).

| Variable                           | Vorgabe                 | Bedeutung                                                     |
| ---------------------------------- | ----------------------- | ------------------------------------------------------------- |
| `AUTH_SECRET`                      | keine, nötig            | Signiert Sitzungen, mindestens 32 Zeichen                     |
| `POSTGRES_PASSWORD`                | keine, nötig            | Passwort der mitgelieferten Datenbank                         |
| `PUBLIC_URL`                       | `http://localhost:3000` | Adresse, unter der Kirja geöffnet wird                        |
| `PORT`                             | `3000`                  | Port auf dem Rechner                                          |
| `KIRJA_IMAGE`                      | leer                    | Fertiges Image. Leer wird es aus diesem Ordner gebaut         |
| `COMPOSE_PROFILES`                 | leer                    | Mit `https` holt Kirja ein Zertifikat für `PUBLIC_URL`        |
| `TRUST_PROXY`                      | `false`                 | `true` hinter einem Reverse Proxy, und nur dann               |
| `SERVER_NAME`                      | `Kirja`                 | Name des Servers, bis ein Admin ihn in der App ändert         |
| `REGISTRATION_MODE`                | `invite`                | `invite`, `open` oder `closed`, bis ein Admin es ändert       |
| `MAX_UPLOAD_MB`                    | `15`                    | Größtes Foto                                                  |
| `MAX_IMPORT_MB`                    | `2048`                  | Größte Datei mit exportierten Daten                           |
| `COLLECTIONS_ENABLED`              | `true`                  | Ob die Rezeptsammlung angezeigt wird                          |
| `COLLECTION_PATHS`                 | `/app/collection`       | Ordner mit Sammlungen, durch Kommas getrennt                  |
| `UPDATE_REPOSITORY`                | im Image gesetzt        | GitHub-Repository für den Update-Hinweis, als `owner/name`    |
| `EXCHANGE_RATES`                   | `true`                  | Wechselkurse der Europäischen Zentralbank holen               |
| `AI_PROVIDER`                      | `none`                  | `anthropic`, `openai`, `openai-compatible` oder `none`        |
| `AI_API_KEY`                       | leer                    | Schlüssel des Anbieters. Er verlässt den Server nie           |
| `AI_BASE_URL`                      | leer                    | Adresse eines lokalen oder kompatiblen Modellservers          |
| `AI_MODEL`                         | `claude-sonnet-5-5`     | Modell für Rezepte, nötig für alle Anbieter außer `anthropic` |
| `AI_MODEL_FAST`                    | `claude-haiku-5-5`      | Modell für kleine Aufgaben, sonst `AI_MODEL`                  |
| `AI_MAX_REQUESTS_PER_USER_PER_DAY` | `100`                   | KI-Aufgaben pro Person und Tag                                |

Ohne Docker Compose braucht der Server außerdem `DATABASE_URL` (Postgres), `MEDIA_ROOT` für Fotos und `WEB_ROOT` mit der gebauten Web-App.

## Entwickeln

Node 26 und pnpm:

```sh
pnpm install
pnpm build:web && pnpm build:server
pnpm lint && pnpm typecheck && pnpm test
```

`pnpm seed:demo` legt auf einem laufenden Server ein Demokonto an und füllt es mit Rezepten, Versionen, Kochtagebuch, Wochenplan, Einkaufsliste und Vorrat. Die Variablen dazu stehen im [englischen README](README.md#development). Nie auf einem Server ausführen, den jemand benutzt.

| Ordner               | Inhalt                                    |
| -------------------- | ----------------------------------------- |
| `apps/app`           | Expo-App für iOS, iPadOS, Android und Web |
| `apps/server`        | API-Server                                |
| `packages/core`      | Fachlogik ohne Ein- und Ausgabe           |
| `packages/contracts` | Schemas für App und Server                |
| `collection`         | Offene Rezeptsammlung                     |

Wie es innen funktioniert, erklären [Datenmodell](docs/DATA_MODEL.md), [Synchronisierung](docs/SYNC.md), [Entscheidungen](docs/DECISIONS.md) und [bekannte Probleme](docs/KNOWN_ISSUES.md) (englisch). In [CONTRIBUTING.md](CONTRIBUTING.md) steht auch, wie du Rezepte zur Sammlung beiträgst.

## Credits

Kirja wurde von [hydniz](https://github.com/hydniz) erstellt. Der Code liegt auf [github.com/hydniz/kirja](https://github.com/hydniz/kirja).

## Lizenz

Copyright (C) 2026 hydniz. Code: AGPL-3.0. Rezeptsammlung: CC BY 4.0.

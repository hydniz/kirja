# Kirja installieren

[English](INSTALL.md)

Du brauchst einen Rechner, der an bleibt, und entweder Docker oder Podman. Mit einem fertigen Image läuft Kirja nach ein, zwei Minuten. Das Image selbst zu bauen dauert einige Minuten länger und braucht mehr Arbeitsspeicher.

| Dein Rechner                 | Nimm                                                              |
| ---------------------------- | ----------------------------------------------------------------- |
| Linux mit Docker             | [Das Skript](#das-skript)                                         |
| Linux mit Podman             | [Das Skript](#das-skript), es benutzt systemd                     |
| Mac                          | [Das Skript](#das-skript) im Terminal                             |
| Windows                      | [Das Skript für Windows](#windows) in PowerShell                  |
| Raspberry Pi und anderes ARM | Das Skript. Ein fertiges Image gibt es nicht, es wird dort gebaut |
| NAS, Portainer und Ähnliches | [Nur die Compose-Datei](#nur-die-compose-datei)                   |

## Docker oder Podman

Überspring das, wenn eins davon schon da ist. Beide sind gleich gut. Fehlt beides, bietet das Skript an, eins zu installieren: Docker Desktop mit Homebrew auf dem Mac, Podman mit der Paketverwaltung unter Linux. Von Hand:

- Docker: Anleitung unter <https://docs.docker.com/engine/install>. Das Compose-Plugin muss dabei sein.
- Podman: `sudo apt install podman` auf Debian und Ubuntu, `sudo dnf install podman` auf Fedora. Ab Version 4.4 reicht das, ältere brauchen dazu `podman-compose`.

## Das Skript

Ein Befehl lädt Kirja in den Ordner `kirja` und startet die Einrichtung:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/hydniz/kirja/main/install.sh)"
```

Hast du den Code schon geklont, führ stattdessen in seinem Ordner `./setup.sh` aus.

Das Skript fragt nach drei Dingen:

1. **Die Adresse.** Zum Ausprobieren reicht Enter für `http://localhost:3000`. Für Handys und andere Rechner siehe [Welche Adresse](#welche-adresse).
2. **Das Zertifikat**, bei einer Adresse mit https.
3. **KI.** Tipp die Zahl eines Anbieters ein, Enter heißt ohne. `./setup.sh ai` fragt später noch einmal.

Danach erzeugt es die Schlüssel, holt das Image, startet alles und wartet, bis Kirja antwortet. Öffne die Adresse und leg gleich das erste Konto an, denn es wird Admin.

Du kannst das Skript jederzeit noch einmal starten. Deine Antworten sind dann die Vorgaben, und Schlüssel werden nie ersetzt.

## Windows

In PowerShell:

```powershell
irm https://raw.githubusercontent.com/hydniz/kirja/main/install.ps1 | iex
```

Das Skript braucht WSL mit einem Linux wie Ubuntu und Docker Desktop. Was fehlt, installiert es nach einer Rückfrage. Will Windows dazwischen neu starten, führ danach denselben Befehl noch einmal aus, es geht dort weiter. Dann kommen dieselben Fragen wie überall.

- Die [Befehle für den Alltag](#befehle-für-den-alltag) gehen in jedem Terminal, ohne `./` und `.sh`: `kirja status`, `kirja backup`, `kirja update`.
- `kirja schedule` nutzt die Aufgabenplanung von Windows. War der Rechner nachts aus, wird das Backup nachgeholt. Du musst dafür angemeldet sein.
- Kirja liegt im Ordner `kirja` des Benutzers in Linux. Der Explorer zeigt ihn unter `\\wsl$`. Ordner von Windows stehen unter `/mnt/c`, zum Beispiel `kirja backup /mnt/c/Backups`.
- Lass Docker Desktop beim Anmelden starten (Settings, General), dann ist Kirja nach einem Neustart wieder da.

## Welche Adresse

| Adresse                     | Funktioniert für               | Du brauchst                                         |
| --------------------------- | ------------------------------ | --------------------------------------------------- |
| `http://localhost:3000`     | Browser auf diesem Rechner     | Nichts                                              |
| `http://192.168.1.20:3000`  | Apps im Heimnetz               | Die Adresse des Rechners im Netz                    |
| `https://kirja.example.com` | Alle Browser und Apps, überall | Eine Domain und ein Zertifikat, siehe nächster Teil |

Browser erlauben Kirja nur mit https oder auf `localhost`, Rezepte offline zu speichern. Das ist eine Regel der Browser.

### Https mit einer Domain

Die Domain muss auf deinen Internetanschluss zeigen, und der Router muss die Ports 80 und 443 an diesen Rechner weiterleiten. Antworte mit ja, wenn das Skript fragt, ob Kirja das Zertifikat holen soll. Dann läuft Caddy mit, holt das Zertifikat bei Let's Encrypt und erneuert es.

### Https mit einem Proxy, den du schon hast

Antworte mit nein und leite den Proxy an den Port weiter. Beispiele für Caddy, nginx und Traefik liegen in `docker/examples`.

### Ohne den Router zu öffnen

Gut geht das mit einem VPN: Dann erreichen nur deine eigenen Geräte Kirja. [Tailscale](https://tailscale.com/kb/1312/serve) kann auch die Adresse mit https liefern. Führ `tailscale serve --bg 3000` aus, gib die angezeigte Adresse in `./setup.sh` ein und antworte beim Zertifikat mit nein.

## Befehle für den Alltag

Sie sind für Docker und Podman gleich.

| Befehl                         | Was er tut                                           |
| ------------------------------ | ---------------------------------------------------- |
| `./kirja.sh status`            | Sagt, ob Kirja läuft und erreichbar ist              |
| `./kirja.sh start`             | Startet, auch nach einer Änderung in `.env`          |
| `./kirja.sh stop`              | Hält an                                              |
| `./kirja.sh logs`              | Zeigt die Meldungen des Servers                      |
| `./kirja.sh backup`            | Sichert Datenbank, Fotos und `.env` in `backups`     |
| `./kirja.sh restore <Ordner>`  | Spielt ein Backup ein                                |
| `./kirja.sh schedule`          | Sichert jede Nacht von selbst                        |
| `./kirja.sh copy <Ort>`        | Kopiert die nächtlichen Backups an einen zweiten Ort |
| `./kirja.sh check <Ordner>`    | Sagt, ob sich ein Backup einspielen lässt            |
| `./kirja.sh password <E-Mail>` | Macht einen Link für ein neues Passwort              |
| `./setup.sh messages`          | Richtet Meldungen bei Problemen ein                  |
| `./kirja.sh update`            | Sichert, holt die neueste Version und startet sie    |
| `./kirja.sh remove`            | Entfernt die Container. Rezepte und Fotos bleiben    |

`./kirja.sh schedule /mnt/backups` macht jede Nacht um 3 Uhr ein Backup, im Ordner `nightly` unter dem genannten (ohne Angabe unter `backups`). Die letzten 14 bleiben, von Hand gemachte werden nie gelöscht. `./kirja.sh schedule off` beendet das. Es nutzt `cron` und geht nur, solange der Rechner an ist. Auf dem Mac gehört Kirja nicht in Dokumente, Schreibtisch oder Downloads, dort lässt macOS `cron` nicht hinein. Ohne `cron` kann ein anderer Zeitplaner `./kirja.sh nightly` aufrufen.

Jedes nächtliche Backup wird zur Probe in eine eigene Datenbank eingespielt. `./kirja.sh copy /mnt/usb` oder `./kirja.sh copy you@nas.example.com:backups` kopiert es außerdem auf eine andere Festplatte oder einen anderen Rechner, `./kirja.sh copy off` beendet das. Für ssh braucht der Benutzer, unter dem `cron` läuft, einen Schlüssel ohne Passwort.

`./setup.sh messages` fragt nach ntfy, Gotify, Discord oder Slack. Du bekommst dann Bescheid, wenn ein Backup fehlschlägt, der Speicher knapp wird, die KI nicht geht oder ein KI-Limit fast erreicht ist, und einmal im Monat einen kurzen Bericht.

Backups enthalten die Schlüssel aus `.env`, gib sie also nicht weiter. Geht die Festplatte kaputt, sind die Backups darauf mit weg, nimm also einen zweiten Ort.

Admins sehen in der App unter Einstellungen, Serververwaltung, wann das letzte Backup entstand, wie viel Platz noch ist, ob etwas schiefging und ob die KI funktioniert.

Kam Kirja über den Installationsbefehl und baust du das Image selbst, starte vor `./kirja.sh update` den Installationsbefehl noch einmal. Er bringt den neuen Code und lässt `.env` stehen.

## Auf einen anderen Rechner umziehen

1. Auf dem alten Rechner `./kirja.sh backup`, dann den neuen Ordner aus `backups` auf den neuen Rechner kopieren.
2. Kirja auf den neuen Rechner holen, aber noch nicht starten. Kopier die Datei `env` aus dem Backup als `.env` in den Ordner von Kirja, dann bleiben alle angemeldet.
3. Leer den Wert von `KIRJA_ENGINE` in `.env`, falls der neue Rechner das andere Container-Programm benutzt.
4. `./setup.sh --defaults`, danach `./kirja.sh restore <Ordner>`.

## Nur die Compose-Datei

Für Portainer, ein NAS oder von Hand. Dafür brauchst du ein fertiges Image, zum Beispiel `ghcr.io/hydniz/kirja:latest`.

1. Nimm [docker-compose.yml](../docker-compose.yml), wie sie ist.
2. Setz diese Variablen, in `.env` daneben oder im Formular deines Programms:

```
KIRJA_IMAGE=ghcr.io/hydniz/kirja:latest
AUTH_SECRET=        (openssl rand -hex 32)
POSTGRES_PASSWORD=  (openssl rand -hex 24)
PUBLIC_URL=https://kirja.example.com
TRUST_PROXY=true
```

3. Starten, von Hand mit `docker compose up -d`.

`TRUST_PROXY=true` ist nur hinter einem Proxy mit https richtig. Alle anderen Variablen erklärt [.env.example](../.env.example) (englisch).

## Podman im Detail

`setup.sh` schreibt Units für systemd nach `~/.config/containers/systemd`, als root nach `/etc/containers/systemd`. Kirja gehört dann zum System wie jeder andere Dienst:

```sh
systemctl --user status kirja
```

- Das Skript bietet an, dass Kirja auch läuft, wenn du nicht angemeldet bist (`loginctl enable-linger`).
- Ports unter 1024 brauchen eine Erlaubnis. Das Skript sagt, wie es geht, wenn es 80 und 443 braucht.
- `./setup.sh --with compose` nimmt stattdessen `podman-compose`. Nach einem Neustart des Rechners startest du Kirja dann selbst mit `./kirja.sh start`.
- Die Daten liegen in beiden Fällen in denselben Volumes, `kirja_postgres` und `kirja_media`. Zum Wechseln erst `./kirja.sh remove`, dann `./setup.sh --with podman` oder `--with compose`.

## Wenn etwas nicht geht

| Was du siehst                                             | Was hilft                                                                                                                                                                                                      |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker antwortet nicht                                    | Linux: `sudo systemctl enable --now docker`, oder dich in die Gruppe `docker` aufnehmen. Mac und Windows: Docker Desktop öffnen, unter Windows dort auch dein Linux bei Resources, WSL integration einschalten |
| `port is already allocated` oder `address already in use` | In `./setup.sh` einen anderen Port nehmen                                                                                                                                                                      |
| Kirja antwortet nicht                                     | `./kirja.sh logs`. Dort steht, welcher Wert in `.env` falsch ist                                                                                                                                               |
| Der Browser sagt, dass Kirja https braucht                | `localhost` oder eine Adresse mit https benutzen, siehe [Welche Adresse](#welche-adresse)                                                                                                                      |
| Die App auf dem Handy findet keinen Server                | `localhost` ist dort das Handy selbst. Gib die Adresse des Servers ein                                                                                                                                         |
| Kein Zertifikat                                           | Die Domain muss zu deinem Anschluss führen, die Ports 80 und 443 zu diesem Rechner                                                                                                                             |
| Das Bauen bricht ohne Grund ab                            | Oft fehlt Arbeitsspeicher. Nimm ein fertiges Image                                                                                                                                                             |
| `password authentication failed`                          | `POSTGRES_PASSWORD` wurde geändert. Setz den alten Wert wieder ein, er steht in jedem Backup                                                                                                                   |

Mehr zum Betrieb steht in [Self-hosting](SELF_HOSTING.md) (englisch).

## Ganz entfernen

`./kirja.sh remove` lässt die Daten liegen. Willst du auch die Rezepte und Fotos von allen löschen, entfern die Volumes mit `docker volume rm kirja_postgres kirja_media kirja_caddy`, bei Podman genauso mit `podman`. Das lässt sich nicht rückgängig machen.

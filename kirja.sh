#!/bin/sh
# Everyday commands for a Kirja server that ./setup.sh has set up.
#   ./kirja.sh status           whether everything runs and can be reached
#   ./kirja.sh start            also after changing .env
#   ./kirja.sh stop
#   ./kirja.sh logs             follows the messages of the server, Ctrl+C ends it
#   ./kirja.sh backup [folder]  database, photos and .env, into backups/ by default
#   ./kirja.sh restore <folder> puts such a backup back
#   ./kirja.sh schedule [folder|off]  a backup every night, the last 14 are kept
#   ./kirja.sh password you@example.com  a link to choose a new password
#   ./kirja.sh update           backs up, gets the newest version and starts it
#   ./kirja.sh remove           removes the containers, recipes and photos stay
set -eu
cd "$(dirname "$0")"
. docker/common.sh

usage() { sed -n '2,12s/^# \{0,1\}//p' "$0"; }
command=${1:-}
[ -n "$command" ] || { usage; exit 0; }
[ -f "$FILE" ] || fail "Erst ./setup.sh ausführen." "Run ./setup.sh first."

# The folder is in $made afterwards.
backup() {
  umask 077
  made=${1:-backups}/$(date +%Y-%m-%d-%H%M%S)
  mkdir -p "$made"
  # The database first: a photo added in between is then in the backup without being used, not
  # the other way round.
  in_postgres pg_dump -U kirja -Fc kirja > "$made/kirja.dump" &&
    in_app tar -C /data/media -cf - . > "$made/media.tar" &&
    cat "$FILE" > "$made/env" ||
    fail "Das Backup ist unvollständig: $made" "The backup is incomplete: $made"
  note_backup
  say "Backup: $made" "Backup: $made"
}
# The app reminds admins when this is long ago. A server before this version cannot store it.
note_backup() {
  in_postgres psql -U kirja -d kirja -q > /dev/null 2>&1 <<SQL || true
INSERT INTO server_settings (id, last_backup_at) VALUES (1, $(date +%s)000)
ON CONFLICT (id) DO UPDATE SET last_backup_at = EXCLUDED.last_backup_at
SQL
}

# Backups of the night have a folder of their own, so that none made by hand is ever deleted.
KEEP=14
nightly() {
  # Under cron, only the folders of the system are searched for programs.
  PATH=$PATH:/usr/local/bin:/opt/homebrew/bin
  folder=${1:-backups}/nightly
  backup "$folder"
  find "$folder" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??-??????' | sort -r |
    tail -n "+$((KEEP + 1))" | while read -r old; do rm -r "${old:?}"; done
}

# In a crontab, \% is a percent sign. For the shell the path stands in quotes.
cron_quote() { printf '%s' "$1" | sed "s/'/'\\\\''/g; s/%/\\\\%/g; s/^/'/; s/\$/'/"; }
schedule() {
  can_schedule ||
    fail "Hier gibt es kein cron. Ruf jede Nacht selbst auf: $PWD/kirja.sh nightly" \
      "There is no cron here. Run this every night yourself: $PWD/kirja.sh nightly"
  if [ "${1:-}" = off ]; then
    if is_scheduled; then unschedule; fi
    say "Es gibt kein nächtliches Backup mehr." "There is no nightly backup any more."
    return
  fi
  target=${1:-$PWD/backups}
  case $target in /*) ;; *) target=$PWD/$target ;; esac
  mkdir -p "$target"
  if has_task_scheduler; then
    case $PWD$target in *[\"\']*) fail "Der Ordner darf keine Anführungszeichen enthalten." \
      "The folder must not contain quotes." ;; esac
    # A computer that is off at night catches up later.
    windows "Register-ScheduledTask -Force -TaskName '$TASK' \
      -Trigger (New-ScheduledTaskTrigger -Daily -At '03:00') \
      -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries) \
      -Action (New-ScheduledTaskAction -Execute 'wsl.exe' \
        -Argument '-d \"$WSL_DISTRO_NAME\" --exec \"$PWD/kirja.sh\" nightly \"$target\"')" ||
      fail "Windows hat die Aufgabe nicht angenommen." "Windows did not accept the task."
  else
    others=$(crontab -l 2> /dev/null | grep -vF "$(cron_mark)" || true)
    {
      [ -z "$others" ] || printf '%s\n' "$others"
      echo "0 3 * * * $(cron_quote "$PWD/kirja.sh") nightly $(cron_quote "$target") > /dev/null $(cron_mark)"
    } | crontab -
  fi
  say "Jede Nacht um 3 Uhr entsteht ein Backup in $target/nightly. Die letzten $KEEP bleiben." \
    "Every night at 3 a backup is made in $target/nightly. The last $KEEP are kept."
}
unschedule() {
  if has_task_scheduler; then
    windows "Unregister-ScheduledTask -TaskName '$TASK' -Confirm:\$false"
  else
    others=$(crontab -l 2> /dev/null | grep -vF "$(cron_mark)" || true)
    printf '%s\n' "$others" | crontab -
  fi
}

restore() {
  from=${1:-}
  [ -n "$from" ] && [ -f "$from/kirja.dump" ] && [ -f "$from/media.tar" ] ||
    fail "Nenn den Ordner eines Backups: ./kirja.sh restore backups/2026-01-31-120000" \
      "Name the folder of a backup: ./kirja.sh restore backups/2026-01-31-120000"
  confirm "Alles auf diesem Server durch das Backup ersetzen?" \
    "Replace everything on this server with the backup?" no || exit 1
  backup
  # Loaded next to the current database, so a broken file changes nothing.
  in_postgres dropdb -U kirja --if-exists kirja_restored 2> /dev/null
  in_postgres createdb -U kirja kirja_restored
  in_postgres pg_restore -U kirja -d kirja_restored --exit-on-error < "$from/kirja.dump" ||
    fail "Das Backup ließ sich nicht lesen, nichts wurde geändert." \
      "The backup could not be read, nothing was changed."
  # Photos are never overwritten with others, names are random.
  in_app tar -C /data/media -xf - < "$from/media.tar" ||
    fail "Die Fotos ließen sich nicht lesen, die Datenbank ist unverändert." \
      "The photos could not be read, the database is unchanged."
  in_postgres psql -U kirja -d postgres -q -v ON_ERROR_STOP=1 \
    -c 'DROP DATABASE kirja WITH (FORCE)' -c 'ALTER DATABASE kirja_restored RENAME TO kirja'
  start_app restart
  wait_until_healthy
  # The restored database only knows older ones.
  note_backup
  say "Das Backup ist eingespielt." "The backup is restored."
}

update() {
  backup
  # An own build needs the new code first.
  if [ -z "$(value KIRJA_IMAGE)" ] && git rev-parse --abbrev-ref '@{upstream}' > /dev/null 2>&1; then
    git pull --ff-only
  fi
  get_image
  start_app
  wait_until_healthy
  say "Kirja läuft in der neuesten Version." "Kirja runs in the newest version."
}

# For admins who cannot sign in any more. Everyone else gets such a link from an admin in the app.
password() {
  [ -n "${1:-}" ] || fail "Nenn die E-Mail-Adresse: ./kirja.sh password you@example.com" \
    "Name the e-mail address: ./kirja.sh password you@example.com"
  code=$(LC_ALL=C tr -dc 'ABCDEFGHJKMNPQRSTVWXYZ23456789' < /dev/urandom | head -c 20)
  found=$(in_postgres psql -U kirja -d kirja -qtA -v ON_ERROR_STOP=1 -v email="$1" <<SQL
INSERT INTO password_links (user_id, code_hash, expires_at)
SELECT id, encode(sha256('$code'), 'hex'), $(($(date +%s) + 86400))000
FROM users WHERE email = lower(:'email') AND disabled_at IS NULL
ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at
RETURNING 'found'
SQL
)
  [ "$found" = found ] || fail "Kein aktives Konto mit dieser Adresse: $1" \
    "No active account with this address: $1"
  say "Mit diesem Link wählst du ein neues Passwort. Er gilt einmal und einen Tag lang:" \
    "Choose a new password with this link. It works once and for one day:"
  echo "$(value PUBLIC_URL)/password/$code"
}

status() {
  if is_healthy; then say "Der Server läuft." "The server is running."
  else fail "Der Server antwortet nicht. Mehr dazu: ./kirja.sh logs" \
    "The server does not answer. Find out more: ./kirja.sh logs"; fi
  address=$(value PUBLIC_URL)
  if curl -fsS --max-time 10 "$address/api/health" > /dev/null; then
    say "Erreichbar unter $address" "Can be reached at $address"
  else
    say "Unter $address ist er von hier aus nicht erreichbar. Prüf Adresse, Proxy und Zertifikat." \
      "It cannot be reached at $address from here. Check the address, the proxy and the certificate."
    exit 1
  fi
}

find_engine
case $command in
  status) status ;;
  start)
    start_app
    wait_until_healthy
    say "Kirja läuft: $(value PUBLIC_URL)" "Kirja is running: $(value PUBLIC_URL)" ;;
  stop) stop_app ;;
  logs) show_logs --tail 100 -f ;;
  backup) backup "${2:-}" ;;
  restore) restore "${2:-}" ;;
  schedule) schedule "${2:-}" ;;
  nightly) nightly "${2:-}" ;;
  password) password "${2:-}" ;;
  update) update ;;
  remove)
    if [ "$engine" = podman ]; then
      stop_app
      remove_units
    else compose down; fi
    ! is_scheduled || schedule off
    say "Entfernt. Rezepte und Fotos liegen noch in den Volumes kirja_postgres und kirja_media." \
      "Removed. Recipes and photos are still in the volumes kirja_postgres and kirja_media." ;;
  *) usage; exit 1 ;;
esac

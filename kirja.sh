#!/bin/sh
# Everyday commands for a Kirja server that ./setup.sh has set up.
#   ./kirja.sh status           whether everything runs and can be reached
#   ./kirja.sh start            also after changing .env
#   ./kirja.sh stop
#   ./kirja.sh logs             follows the messages of the server, Ctrl+C ends it
#   ./kirja.sh backup [folder]  database, photos and .env, into backups/ by default
#   ./kirja.sh restore <folder> puts such a backup back
#   ./kirja.sh update           backs up, gets the newest version and starts it
#   ./kirja.sh remove           removes the containers, recipes and photos stay
set -eu
cd "$(dirname "$0")"
. docker/common.sh

usage() { sed -n '2,10s/^# \{0,1\}//p' "$0"; }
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
  say "Backup: $made" "Backup: $made"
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
  update) update ;;
  remove)
    if [ "$engine" = podman ]; then
      stop_app
      remove_units
    else compose down; fi
    say "Entfernt. Rezepte und Fotos liegen noch in den Volumes kirja_postgres und kirja_media." \
      "Removed. Recipes and photos are still in the volumes kirja_postgres and kirja_media." ;;
  *) usage; exit 1 ;;
esac

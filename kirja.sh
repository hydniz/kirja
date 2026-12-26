#!/bin/sh
# Everyday commands for a Kirja server that ./setup.sh has set up.
#   ./kirja.sh status           whether everything runs and can be reached
#   ./kirja.sh start            also after changing .env
#   ./kirja.sh stop
#   ./kirja.sh logs             follows the messages of the server, Ctrl+C ends it
#   ./kirja.sh backup [folder]  database, photos and .env, into backups/ by default
#   ./kirja.sh restore <folder> puts such a backup back
#   ./kirja.sh schedule [folder|off]  a backup every night, the last 14 are kept
#   ./kirja.sh copy <folder|user@host:folder|off>  a second copy of every backup of the night
#   ./kirja.sh check <folder>   whether a backup can be restored, changes nothing
#   ./kirja.sh password you@example.com  a link to choose a new password
#   ./kirja.sh update           backs up, gets the newest version and starts it
#   ./kirja.sh remove           removes the containers, recipes and photos stay
set -eu
cd "$(dirname "$0")"
. docker/common.sh

usage() { sed -n '2,14s/^# \{0,1\}//p' "$0"; }
command=${1:-}
[ -n "$command" ] || { usage; exit 0; }
[ -f "$FILE" ] || fail "Erst ./setup.sh ausführen." "Run ./setup.sh first."

# The folder is in $made afterwards. Until it is complete it has another name.
backup() {
  umask 077
  while :; do
    made=${1:-backups}/$(date +%Y-%m-%d-%H%M%S)
    [ -e "$made" ] || break
    sleep 1
  done
  part=$made.part
  mkdir -p "$part"
  # The database first: a photo added in between is then in the backup without being used, not
  # the other way round.
  in_postgres pg_dump -U kirja -Fc kirja > "$part/kirja.dump" &&
    in_app tar -C /data/media -cf - . > "$part/media.tar" &&
    cat "$FILE" > "$part/env" &&
    mv "$part" "$made" || {
    rm -rf "${part:?}"
    fail "Das Backup hat nicht geklappt." "The backup failed."
  }
  note "last_backup_at" "$(date +%s)000"
  say "Backup: $made" "Backup: $made"
}

# Tells the app something about the backups. A server before this version cannot store it.
note() {
  in_postgres psql -U kirja -d kirja -q > /dev/null 2>&1 <<SQL || true
INSERT INTO server_settings (id, $1) VALUES (1, $2)
ON CONFLICT (id) DO UPDATE SET $1 = ${3:-EXCLUDED.$1}
SQL
}
note_nightly() {
  note nightly "'$1'" "coalesce(server_settings.nightly, '{}') || EXCLUDED.nightly"
}
# For the report of the month.
count_night() {
  in_postgres psql -U kirja -d kirja -q > /dev/null 2>&1 <<SQL || true
INSERT INTO server_months (month, kind, value)
VALUES (to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM'), '$1', 1)
ON CONFLICT (month, kind) DO UPDATE SET value = server_months.value + 1
SQL
}

# Restores a backup next to the real data and removes it again.
check() {
  [ -f "$1/kirja.dump" ] && [ -f "$1/media.tar" ] || return 1
  in_postgres dropdb -U kirja --if-exists kirja_check < /dev/null 2> /dev/null &&
    in_postgres createdb -U kirja kirja_check < /dev/null || return 1
  recipes=
  if in_postgres pg_restore -U kirja -d kirja_check --exit-on-error < "$1/kirja.dump"; then
    recipes=$(in_postgres psql -U kirja -d kirja_check -qtA \
      -c 'SELECT count(*) FROM recipes WHERE deleted_at IS NULL' < /dev/null) || recipes=
  fi
  in_postgres dropdb -U kirja kirja_check < /dev/null || true
  files=$(tar -tf "$1/media.tar") || return 1
  photos=$(printf '%s\n' "$files" | grep -vc '/$') || true
  case $recipes in '' | *[!0-9]*) return 1 ;; esac
}

# --- A second place for the backups of the night --------------------------------------------------

MARK=.kirja-backups
is_remote() { case $1 in /*) return 1 ;; *) return 0 ;; esac; }
# Without questions and without an agent, the way cron runs it.
remote() { env -u SSH_AUTH_SOCK ssh -o BatchMode=yes -o ConnectTimeout=20 "${place%%:*}" "$1"; }

# Keeps the newest ones in this folder, only what looks like a backup is ever deleted.
KEEP=14
PRUNE="find . -mindepth 1 -maxdepth 1 -type d -name '20??-??-??-??????' | sort -r |
  tail -n +$((KEEP + 1)) | while read -r old; do rm -r \"\${old:?}\"; done"

# Copies a backup and compares what arrived. The mark shows that the disk is really there, a
# folder without its disk would fill up this one.
copy_backup() {
  place=$(value BACKUP_COPY_TO)
  name=${1##*/}
  sums=$(cd "$1" && cksum kirja.dump media.tar env) || return 1
  if is_remote "$place"; then
    folder=${place#*:}
    arrived=$(tar -C "$1" -cf - . | remote "set -e; umask 077; cd '$folder'; test -f $MARK
      rm -rf incoming; mkdir incoming; tar -C incoming -xf -
      cd incoming; cksum kirja.dump media.tar env") && [ "$arrived" = "$sums" ] &&
      remote "cd '$folder' && mv incoming '$name' && $PRUNE" < /dev/null
  else
    [ -f "$place/$MARK" ] && rm -rf "${place:?}/incoming" && cp -R "$1" "$place/incoming" &&
      [ "$(cd "$place/incoming" && cksum kirja.dump media.tar env)" = "$sums" ] &&
      mv "$place/incoming" "$place/$name" && (cd "$place" && eval "$PRUNE")
  fi
}

copy() {
  place=${1:-}
  case $place in
    off)
      store BACKUP_COPY_TO ''
      say "Es entsteht keine zweite Kopie mehr." "There is no second copy any more."
      return ;;
    /*) mkdir -p "$place" && : > "$place/$MARK" ||
      fail "In $place lässt sich nichts speichern." "Nothing can be stored in $place." ;;
    *[!A-Za-z0-9@._:/-]*) fail "Der Ort darf nur einfache Zeichen enthalten." \
      "The place may only contain simple characters." ;;
    ?*:?*)
      remote "umask 077; mkdir -p '${place#*:}' && : > '${place#*:}/$MARK'" < /dev/null ||
        fail "Die Anmeldung mit ssh muss ohne Passwort gehen. Prüf es mit: ssh ${place%%:*}" \
          "Signing in with ssh has to work without a password. Check it with: ssh ${place%%:*}" ;;
    *) fail "Nenn einen Ordner oder einen anderen Rechner: ./kirja.sh copy /mnt/disk/kirja, ./kirja.sh copy user@nas:kirja" \
      "Name a folder or another machine: ./kirja.sh copy /mnt/disk/kirja, ./kirja.sh copy user@nas:kirja" ;;
  esac
  store BACKUP_COPY_TO "$place"
  say "Jedes nächtliche Backup wird auch nach $place kopiert. Die letzten $KEEP bleiben." \
    "Every backup of the night is also copied to $place. The last $KEEP are kept."
  is_scheduled || say "Es gibt noch kein nächtliches Backup: ./kirja.sh schedule" \
    "There is no backup every night yet: ./kirja.sh schedule"
}

# Tells the service from ./setup.sh messages. This also works while the server is down.
notify() {
  url=$(value NOTIFY_URL)
  [ -n "$url" ] || return 0
  token=$(value NOTIFY_TOKEN)
  type='application/json'
  case $(value NOTIFY_SERVICE) in
    gotify) body="{\"title\":\"Kirja\",\"message\":\"$1\",\"priority\":5}" ;;
    discord) body="{\"content\":\"Kirja: $1\"}" ;;
    slack) body="{\"text\":\"Kirja: $1\"}" ;;
    *) body=$1; type='text/plain; charset=utf-8' ;;
  esac
  # Read from the input, so that the token does not show up in the list of processes.
  { echo "Title: Kirja"; [ -z "$token" ] || echo "Authorization: Bearer $token"; } |
    curl -fsS --max-time 20 -H @- -H "Content-Type: $type" -d "$body" "$url" > /dev/null || true
}

# Backups of the night have a folder of their own, so that none made by hand is ever deleted.
nightly() {
  # Under cron, only the folders of the system are searched for programs.
  PATH=$PATH:/usr/local/bin:/opt/homebrew/bin
  # Cron knows no language either.
  case $(value NOTIFY_LANGUAGE) in de) german=yes ;; en) german=no ;; esac
  folder=${1:-backups}/nightly
  now=$(date +%s)000
  problem=
  made=$( (backup "$folder" > /dev/null) || exit 1
    find "$folder" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??-??????' | sort | tail -n 1) ||
    problem=backup
  if [ -z "$problem" ]; then
    if check "$made"; then
      note_nightly "{\"checkedAt\":$now,\"recipes\":$recipes,\"photos\":${photos:-0}}"
      # Only now, a broken backup must not push out a good one, here or in the second place.
      (cd "$folder" && eval "$PRUNE")
      if [ -z "$(value BACKUP_COPY_TO)" ]; then :
      elif copy_backup "$made"; then note_nightly "{\"copiedAt\":$now}"
      else problem=copy; fi
    else problem=check; fi
  fi
  case $problem in
    '')
      note_nightly '{"problem":null}'
      count_night backup
      return ;;
    backup) message=$(text "Das Backup der Nacht ist fehlgeschlagen." \
      "The backup of the night failed.") ;;
    check) message=$(text "Das Backup der Nacht lässt sich nicht einspielen." \
      "The backup of the night cannot be restored.") ;;
    copy) message=$(text "Das Backup der Nacht kam nicht am zweiten Ort an." \
      "The backup of the night did not reach the second place.") ;;
  esac
  note_nightly "{\"problem\":\"$problem\"}"
  count_night backup_failed
  notify "$message"
  fail "$message" "$message"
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
  note "last_backup_at" "$(date +%s)000"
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
  copy) copy "${2:-}" ;;
  check)
    check "${2:-}" ||
      fail "Dieses Backup lässt sich nicht einspielen." "This backup cannot be restored."
    say "Das Backup lässt sich einspielen. Rezepte: $recipes, Dateien von Fotos: $photos" \
      "The backup can be restored. Recipes: $recipes, files of photos: $photos" ;;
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

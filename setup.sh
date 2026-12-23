#!/bin/sh
# Asks for the few values a Kirja server needs, writes .env and starts it with Docker.
#   ./setup.sh            first setup, or change the answers later
#   ./setup.sh ai         only the AI settings
#   ./setup.sh --no-start only write .env
set -eu
cd "$(dirname "$0")"

FILE=.env
only=all
start=yes
for argument in "$@"; do
  case $argument in
    ai) only=ai ;;
    --no-start) start=no ;;
    *) sed -n '2,5s/^# \{0,1\}//p' "$0"; exit 1 ;;
  esac
done

case ${LC_ALL:-${LC_MESSAGES:-${LANG:-}}} in de*) german=yes ;; *) german=no ;; esac
# say "German" "English"
text() { if [ $german = yes ]; then printf '%s' "$1"; else printf '%s' "$2"; fi; }
say() { text "$1" "$2"; echo; }
fail() { say "$1" "$2" >&2; exit 1; }

# Current value of a variable, without the quotes this script writes.
value() {
  [ -f "$FILE" ] || return 0
  sed -n "s/^$1=//p" "$FILE" | tail -n 1 | sed "s/^'\(.*\)'\$/\1/"
}

# Writes a variable: in the place it has, also when it is commented out there, or at the end.
store() {
  case $2 in *"'"*) fail "Ein Wert darf kein ' enthalten." "A value must not contain a '." ;; esac
  NAME=$1 VALUE=$2 awk '
    BEGIN { name = ENVIRON["NAME"]; line = name "=\047" ENVIRON["VALUE"] "\047" }
    !done && (index($0, name "=") == 1 || index($0, "# " name "=") == 1) { print line; done = 1; next }
    { print }
    END { if (!done) print line }
  ' "$FILE" > "$FILE.new"
  # Written into the same file, so that its permissions stay.
  cat "$FILE.new" > "$FILE"
  rm "$FILE.new"
}

# ask "German" "English" "default", the answer is in $answer
ask() {
  text "$1" "$2"
  if [ -n "$3" ]; then printf ' [%s]' "$3"; fi
  printf ': '
  read -r answer || fail "Abgebrochen." "Cancelled."
  answer=${answer:-$3}
}

# The same for secrets: nothing appears while typing, and a known one is only mentioned.
ask_secret() {
  text "$1" "$2"
  if [ -n "$3" ]; then text " [bleibt]" " [unchanged]"; fi
  printf ': '
  if [ -t 0 ]; then stty -echo; trap 'stty echo; exit 1' INT TERM; fi
  read -r answer || answer=
  if [ -t 0 ]; then stty echo; trap - INT TERM; fi
  echo
  answer=${answer:-$3}
}

random() { od -An -N "$1" -tx1 /dev/urandom | tr -d ' \n'; }

if docker compose version > /dev/null 2>&1; then compose='docker compose'
elif podman compose version > /dev/null 2>&1; then compose='podman compose'
elif [ $start = yes ]; then
  fail "Docker mit Compose fehlt: https://docs.docker.com/engine/install" \
    "Docker with Compose is missing: https://docs.docker.com/engine/install"
fi

umask 077
if [ ! -f "$FILE" ]; then
  if [ -f .env.example ]; then cat .env.example > "$FILE"; else : > "$FILE"; fi
fi
chmod 600 "$FILE"

# Secrets are made once. A new database password would lock Kirja out of its own database.
case $(value AUTH_SECRET) in
  '' | replace-me*) store AUTH_SECRET "$(random 32)" ;;
esac
[ -n "$(value POSTGRES_PASSWORD)" ] || store POSTGRES_PASSWORD "$(random 24)"

if [ $only = all ]; then
  while :; do
    ask "Adresse, unter der Kirja erreichbar ist" "Address people open Kirja with" \
      "$(value PUBLIC_URL)"
    answer=${answer%/}
    case $answer in
      http://?* | https://?*) break ;;
      *) say "Bitte mit http:// oder https:// beginnen." "Please start with http:// or https://." ;;
    esac
  done
  store PUBLIC_URL "$answer"
  case $answer in
    https://*)
      # Https is made by something in front of Kirja, which then names the real addresses.
      store TRUST_PROXY true ;;
    http://localhost* | http://127.0.0.1*)
      store TRUST_PROXY false ;;
    *)
      store TRUST_PROXY false
      say "Ohne https läuft Kirja nur in den Apps, nicht im Browser." \
        "Without https Kirja works in the apps only, not in a browser." ;;
  esac

  while :; do
    ask "Port auf diesem Rechner" "Port on this machine" "$(value PORT)"
    answer=${answer:-3000}
    case $answer in *[!0-9]*) ;; *) [ "$answer" -ge 1 ] && [ "$answer" -le 65535 ] && break ;; esac
    say "Eine Zahl von 1 bis 65535." "A number from 1 to 65535."
  done
  store PORT "$answer"

  # A clone from GitHub knows where its finished image is.
  if [ -z "$(value KIRJA_IMAGE)" ]; then
    origin=$(git config --get remote.origin.url 2> /dev/null || true)
    repository=$(printf '%s' "$origin" |
      sed -n 's#^.*github\.com[:/]\([^/]*/[^/]*\)$#\1#p' | sed 's/\.git$//' | tr '[:upper:]' '[:lower:]')
    [ -z "$repository" ] || store KIRJA_IMAGE "ghcr.io/$repository:latest"
  fi
fi

while :; do
  current=$(value AI_PROVIDER)
  ask "KI: none, anthropic, openai oder openai-compatible" \
    "AI: none, anthropic, openai or openai-compatible" "${current:-none}"
  case $answer in none | anthropic | openai | openai-compatible) break ;; esac
done
provider=$answer
key=$(value AI_API_KEY)
base=$(value AI_BASE_URL)
model=$(value AI_MODEL)
# Models and addresses of one provider mean nothing to another.
if [ "$provider" != "$current" ]; then key=; base=; model=; store AI_MODEL_FAST ''; fi
if [ "$provider" = openai-compatible ]; then
  ask "Adresse des Modellservers" "Address of the model server" "${base:-http://ollama:11434/v1}"
  base=$answer
fi
if [ "$provider" != none ]; then
  while :; do
    ask_secret "Schlüssel" "Key" "$key"
    key=$answer
    [ -n "$key" ] || [ "$provider" = openai-compatible ] || continue
    break
  done
fi
case $provider in openai*)
  while :; do
    ask "Modell" "Model" "$model"
    model=$answer
    [ -z "$model" ] || break
  done ;;
esac
store AI_PROVIDER "$provider"
store AI_API_KEY "$key"
store AI_BASE_URL "$base"
store AI_MODEL "$model"

say "Gespeichert in .env. Bewahr die Datei gut auf, sie enthält die Schlüssel." \
  "Saved in .env. Keep the file safe, it holds the keys."
[ $start = yes ] || exit 0

if [ -n "$(value KIRJA_IMAGE)" ] && $compose pull app; then
  $compose up -d --no-build
elif [ -f docker/Dockerfile ]; then
  say "Kein fertiges Image gefunden, Kirja wird hier gebaut. Das dauert einige Minuten." \
    "No finished image found, building Kirja here. This takes a few minutes."
  $compose up -d --build
else
  fail "Setz KIRJA_IMAGE in .env auf ein fertiges Image." "Set KIRJA_IMAGE in .env to a finished image."
fi

port=$(value PORT)
tries=60
until curl -fs "http://127.0.0.1:$port/api/health" > /dev/null 2>&1 ||
  wget -qO- "http://127.0.0.1:$port/api/health" > /dev/null 2>&1; do
  tries=$((tries - 1))
  if [ $tries -eq 0 ]; then
    $compose logs --tail 30 app
    fail "Kirja antwortet nicht. Oben steht, was der Server meldet." \
      "Kirja does not answer. The messages of the server are above."
  fi
  sleep 2
done
address=$(value PUBLIC_URL)
say "Kirja läuft: $address" "Kirja is running: $address"
say "Das erste Konto wird Admin, leg es am besten gleich an." \
  "The first account becomes the admin, so create it right away."

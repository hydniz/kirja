# shellcheck shell=sh
# Shared by setup.sh and kirja.sh, which read it in from the folder of Kirja. Plain sh, also for
# macOS and small Linux systems.

FILE=.env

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
  rm .env.new
}

# ask "German" "English" "default", the answer is in $answer
ask() {
  text "$1" "$2"
  if [ -n "$3" ]; then printf ' [%s]' "$3"; fi
  printf ': '
  read -r answer || { echo; fail "Abgebrochen." "Cancelled."; }
  answer=${answer:-$3}
}

# confirm "German" "English" yes|no, true for yes
confirm() {
  while :; do
    if [ "$3" = yes ]; then ask "$1" "$2" "$(text ja yes)"; else ask "$1" "$2" "$(text nein no)"; fi
    case $answer in
      j | J | ja | Ja | y | Y | yes | Yes) return 0 ;;
      n | N | nein | Nein | no | No) return 1 ;;
    esac
  done
}

# --- What runs the containers ---------------------------------------------------------------------
# docker   Docker with compose
# podman   Podman, started by systemd through Quadlet, without compose
# compose  Podman with a compose command, where Quadlet is missing

is_root() { [ "$(id -u)" = 0 ]; }

# Missing under cron, and systemctl --user does not work without it.
if [ -z "${XDG_RUNTIME_DIR:-}" ] && [ -d "/run/user/$(id -u)" ]; then
  XDG_RUNTIME_DIR=/run/user/$(id -u)
  export XDG_RUNTIME_DIR
fi

# Some systems have a docker command that is Podman.
has_docker() {
  command -v docker > /dev/null && ! docker --version 2> /dev/null | grep -qi podman
}
has_docker_compose() {
  docker compose version > /dev/null 2>&1 || command -v docker-compose > /dev/null
}
systemd() { if is_root; then systemctl "$@"; else systemctl --user "$@"; fi; }
has_quadlet() {
  command -v podman > /dev/null && command -v systemctl > /dev/null || return 1
  systemd show-environment > /dev/null 2>&1 || return 1
  for folder in /usr/libexec/podman /usr/lib/podman /usr/local/libexec/podman; do
    [ ! -x "$folder/quadlet" ] || return 0
  done
  return 1
}
has_podman_compose() {
  command -v podman > /dev/null || return 1
  podman compose version > /dev/null 2>&1 || command -v podman-compose > /dev/null
}

# Sets $engine: the one given, the one used before, or what this machine has.
find_engine() {
  engine=${1:-$(value KIRJA_ENGINE)}
  if [ -z "$engine" ]; then
    if has_docker && has_docker_compose; then engine=docker
    elif has_quadlet; then engine=podman
    elif has_podman_compose; then engine=compose
    elif has_docker; then engine=docker
    else
      say "Kirja braucht Docker oder Podman. Installier eins davon und starte das Skript noch einmal." \
        "Kirja needs Docker or Podman. Install one of them and run the script again." >&2
      echo "  Docker: https://docs.docker.com/engine/install" >&2
      echo "  Podman: https://podman.io/docs/installation" >&2
      exit 1
    fi
  fi
  case $engine in
    docker)
      has_docker ||
        fail "Docker fehlt: https://docs.docker.com/engine/install" \
          "Docker is missing: https://docs.docker.com/engine/install"
      has_docker_compose ||
        fail "Docker fehlt das Compose-Plugin: https://docs.docker.com/compose/install" \
          "Docker lacks the compose plugin: https://docs.docker.com/compose/install"
      docker info > /dev/null 2>&1 || {
        say "Docker antwortet nicht. Entweder läuft es nicht, oder du darfst es nicht benutzen:" \
          "Docker does not answer. Either it is not running, or you may not use it:" >&2
        echo "  sudo systemctl enable --now docker" >&2
        echo "  sudo usermod -aG docker $(id -un)" >&2
        fail "Nach dem zweiten Befehl musst du dich neu anmelden." \
          "Sign out and in again after the second command."
      } ;;
    podman)
      has_quadlet ||
        fail "Dafür fehlt Podman ab Version 4.4 mit systemd. Ohne geht es mit ./setup.sh --with compose" \
          "This needs Podman 4.4 or newer with systemd. Without them, use ./setup.sh --with compose" ;;
    compose)
      has_podman_compose ||
        fail "Es fehlt podman-compose: https://github.com/containers/podman-compose" \
          "podman-compose is missing: https://github.com/containers/podman-compose" ;;
    *)
      fail "Möglich sind docker, podman und compose." "Choose docker, podman or compose." ;;
  esac
}

compose() {
  # Not every compose command reads these two from .env.
  COMPOSE_PROFILES=$(value COMPOSE_PROFILES)
  COMPOSE_PROJECT_NAME=$(value COMPOSE_PROJECT_NAME)
  export COMPOSE_PROFILES COMPOSE_PROJECT_NAME
  if [ "$engine" = docker ]; then
    if docker compose version > /dev/null 2>&1; then docker compose "$@"
    else docker-compose "$@"; fi
  elif podman compose version > /dev/null 2>&1; then
    PODMAN_COMPOSE_WARNING_LOGS=false podman compose "$@"
  else
    podman-compose "$@"
  fi
}

# --- Podman with systemd --------------------------------------------------------------------------

units_folder() {
  if is_root; then echo /etc/containers/systemd
  else echo "${XDG_CONFIG_HOME:-$HOME/.config}/containers/systemd"; fi
}
wants_https() { case $(value COMPOSE_PROFILES) in *https*) return 0 ;; *) return 1 ;; esac; }
image_name() {
  image=$(value KIRJA_IMAGE)
  echo "${image:-localhost/kirja:latest}"
}
units() {
  if wants_https; then echo kirja-postgres kirja kirja-https; else echo kirja-postgres kirja; fi
}

# For the right side of sed, and percent signs mean something to systemd.
escape() { printf '%s' "$1" | sed 's/[&|\\]/\\&/g; s/%/%%/g'; }

# Writes the units from docker/podman with the values of .env. Done at every start, so that a
# change in .env arrives.
write_units() {
  target=$(units_folder)
  mkdir -p "$target"
  port=$(value PORT)
  for unit in docker/podman/*; do
    case $unit in *kirja-https*) wants_https || continue ;; esac
    sed -e "s|@FOLDER@|$(escape "$PWD")|g" -e "s|@IMAGE@|$(escape "$(image_name)")|g" \
      -e "s|@PORT@|$(escape "${port:-3000}")|g" \
      -e "s|@PUBLIC_URL@|$(escape "$(value PUBLIC_URL)")|g" "$unit" > "$target/${unit##*/}"
  done
  wants_https || rm -f "${target:?}/kirja-https.container"
  # The same address compose puts together itself.
  store DATABASE_URL "postgres://kirja:$(value POSTGRES_PASSWORD)@postgres:5432/kirja"
  systemd daemon-reload
}
remove_units() {
  target=$(units_folder)
  for name in kirja.network kirja-postgres.container kirja.container kirja-https.container; do
    rm -f "${target:?}/${name:?}"
  done
  systemd daemon-reload
  systemd stop kirja-network 2> /dev/null || true
  podman network rm kirja > /dev/null 2>&1 || true
}

# --- The same for all of them ---------------------------------------------------------------------

# With "restart" also when nothing in .env changed.
start_app() {
  if [ "$engine" = podman ]; then
    wants_https || systemd stop kirja-https 2> /dev/null || true
    write_units
    # systemd believes the network is still there when somebody cleaned up in Podman.
    podman network exists kirja || systemd stop kirja-network 2> /dev/null || true
    # shellcheck disable=SC2046
    systemd restart $(units) || {
      if is_root; then own=; else own=--user; fi
      fail "Podman konnte Kirja nicht starten. Mehr dazu: journalctl $own -n 50 -u kirja -u kirja-postgres" \
        "Podman could not start Kirja. Find out more: journalctl $own -n 50 -u kirja -u kirja-postgres"
    }
    return
  fi
  wants_https || compose --profile https rm -sf https > /dev/null 2>&1 || true
  if [ "${1:-}" = restart ]; then
    compose up -d --no-build --force-recreate
  else
    compose up -d --no-build
  fi
}
stop_app() {
  # shellcheck disable=SC2046
  if [ "$engine" = podman ]; then systemd stop $(units); else compose stop; fi
}
# Loads the finished image, or builds one.
get_image() {
  if [ -n "$(value KIRJA_IMAGE)" ]; then
    if [ "$engine" = docker ]; then docker pull "$(image_name)" && return 0
    else podman pull "$(image_name)" && return 0; fi
  fi
  [ -f docker/Dockerfile ] ||
    fail "Setz KIRJA_IMAGE in .env auf ein fertiges Image." \
      "Set KIRJA_IMAGE in .env to a finished image."
  say "Kirja wird hier gebaut. Das dauert einige Minuten." \
    "Building Kirja here. This takes a few minutes."
  # Podman drops the health check from images in its own format.
  if [ "$engine" = docker ]; then docker build -f docker/Dockerfile -t "$(image_name)" .
  else podman build --format docker -f docker/Dockerfile -t "$(image_name)" .; fi
}
in_postgres() {
  if [ "$engine" = podman ]; then podman exec -i kirja-postgres "$@"
  else compose exec -T postgres "$@"; fi
}
in_app() {
  if [ "$engine" = podman ]; then podman exec -i kirja "$@"; else compose exec -T app "$@"; fi
}
show_logs() {
  if [ "$engine" = podman ]; then podman logs "$@" kirja; else compose logs "$@" app; fi
}
is_healthy() {
  port=$(value PORT)
  port=${port##*:}
  health="http://127.0.0.1:${port:-3000}/api/health"
  curl -fs "$health" > /dev/null 2>&1 || wget -qO- "$health" > /dev/null 2>&1
}
wait_until_healthy() {
  tries=60
  until is_healthy; do
    tries=$((tries - 1))
    if [ $tries -eq 0 ]; then
      show_logs --tail 30 || true
      fail "Kirja antwortet nicht. Oben steht, was der Server meldet." \
        "Kirja does not answer. The messages of the server are above."
    fi
    sleep 2
  done
}

#!/bin/sh
# Asks for the few values a Kirja server needs, writes .env and starts it with Docker or Podman.
#   ./setup.sh               first setup, or change the answers later
#   ./setup.sh ai            only the AI settings
#   ./setup.sh messages      only where messages about problems go
#   ./setup.sh --defaults    no questions, for http://localhost:3000 or what .env says
#   ./setup.sh --with podman use docker, podman or compose (podman-compose) instead of the best fit
#   ./setup.sh --no-start    only write .env
# Everyday commands such as backups and updates are in ./kirja.sh.
set -eu
cd "$(dirname "$0")"
. docker/common.sh

only=all
start=yes
questions=yes
chosen=
while [ $# -gt 0 ]; do
  case $1 in
    ai) only=ai ;;
    messages) only=messages ;;
    --no-start) start=no ;;
    --defaults) questions=no ;;
    --with) chosen=${2:-}; [ $# -lt 2 ] || shift ;;
    *) sed -n '2,9s/^# \{0,1\}//p' "$0"; exit 1 ;;
  esac
  shift
done

# The same as ask for secrets: nothing appears while typing, and a known one is only mentioned.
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

if [ $start = yes ] && [ $questions = yes ] && [ -z "$chosen$(value KIRJA_ENGINE)" ]; then
  has_engine || offer_engine
fi
[ $start = no ] && [ -z "$chosen" ] || find_engine "$chosen"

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
[ -z "${engine:-}" ] || store KIRJA_ENGINE "$engine"
[ -n "$(value PORT)" ] || store PORT 3000
[ -n "$(value COMPOSE_PROJECT_NAME)" ] || store COMPOSE_PROJECT_NAME kirja

# A clone from GitHub knows where its finished image is, install.sh passes the repository on.
if [ -z "$(value KIRJA_IMAGE)" ]; then
  origin=$(git config --get remote.origin.url 2> /dev/null || true)
  repository=${KIRJA_REPOSITORY:-$(printf '%s' "$origin" |
    sed -n 's#^.*github\.com[:/]\([^/]*/[^/]*\)$#\1#p' | sed 's/\.git$//')}
  repository=$(printf '%s' "$repository" | tr '[:upper:]' '[:lower:]')
  [ -z "$repository" ] || store KIRJA_IMAGE "ghcr.io/$repository:latest"
fi

ask_port() {
  while :; do
    ask "Port auf diesem Rechner" "Port on this machine" "$(value PORT)"
    case ${answer##*:} in
      '' | *[!0-9]*) ;;
      *) [ "${answer##*:}" -ge 1 ] && [ "${answer##*:}" -le 65535 ] && break ;;
    esac
    say "Eine Zahl von 1 bis 65535." "A number from 1 to 65535."
  done
  store PORT "$answer"
}

ask_address() {
  say "Unter welcher Adresse öffnen alle Kirja? Beispiele:" "Which address does everyone open Kirja with? Examples:"
  say "  http://localhost:3000        nur auf diesem Rechner, zum Ausprobieren" \
    "  http://localhost:3000        only on this machine, to try it"
  say "  https://kirja.example.com    für alle Geräte, auch im Browser" \
    "  https://kirja.example.com    for all devices, also in a browser"
  say "  http://192.168.1.20:3000     im Heimnetz, nur für die Apps" \
    "  http://192.168.1.20:3000     in the home network, for the apps only"
  while :; do
    ask "Adresse" "Address" "$(value PUBLIC_URL)"
    answer=${answer%/}
    case $answer in
      *' '* | http://*/* | https://*/*)
        say "Nur die Adresse, ohne Leerzeichen und ohne Pfad." \
          "Only the address, without spaces and without a path." ;;
      http://?* | https://?*) break ;;
      *) say "Bitte mit http:// oder https:// beginnen." "Please start with http:// or https://." ;;
    esac
  done
  address=$answer
  host=${address#*://}

  case $address in
    https://*)
      # Https is made by something in front of Kirja, which then names the real addresses.
      store TRUST_PROXY true
      current=no
      ! wants_https || current=yes
      say "Für https braucht es ein Zertifikat. Kirja holt es selbst, wenn die Ports 80 und 443 aus dem Internet auf diesem Rechner landen. Läuft schon ein Proxy wie Caddy, nginx oder Traefik, antworte nein." \
        "Https needs a certificate. Kirja gets it by itself when ports 80 and 443 lead from the internet to this machine. If a proxy such as Caddy, nginx or Traefik is running already, answer no."
      if confirm "Soll Kirja das Zertifikat holen?" "Should Kirja get the certificate?" $current; then
        store COMPOSE_PROFILES https
        # Only the part that makes https talks to Kirja, nobody can go around it.
        port=$(value PORT)
        store PORT "127.0.0.1:${port##*:}"
        check_low_ports
      else
        store COMPOSE_PROFILES ''
        ask_port
        port=$(value PORT)
        say "Dein Proxy leitet $address an Port ${port##*:} dieses Rechners weiter. Beispiele: docker/examples" \
          "Your proxy sends $address to port ${port##*:} of this machine. Examples: docker/examples"
      fi ;;
    *)
      store TRUST_PROXY false
      store COMPOSE_PROFILES ''
      # Without https in front, other devices have to reach the port themselves.
      port=$(value PORT)
      store PORT "${port##*:}"
      case $host in
        *:*) store PORT "${host##*:}" ;;
        *)
          ask_port
          port=$(value PORT)
          [ "${port##*:}" = 80 ] || address=$address:${port##*:} ;;
      esac
      case $host in
        localhost* | 127.0.0.1*) ;;
        *) say "Ohne https läuft Kirja nur in den Apps, nicht im Browser." \
          "Without https Kirja works in the apps only, not in a browser." ;;
      esac ;;
  esac
  store PUBLIC_URL "$address"
}

# Podman without root may not open ports below 1024 unless the system allows it.
check_low_ports() {
  [ "${engine:-docker}" != docker ] && ! is_root || return 0
  lowest=$(cat /proc/sys/net/ipv4/ip_unprivileged_port_start 2> /dev/null || echo 0)
  [ "$lowest" -gt 80 ] || return 0
  say "Podman darf die Ports 80 und 443 noch nicht öffnen. Führ das hier einmal aus:" \
    "Podman may not open ports 80 and 443 yet. Run this once:"
  echo "  echo net.ipv4.ip_unprivileged_port_start=80 | sudo tee /etc/sysctl.d/99-kirja.conf"
  echo "  sudo sysctl --system"
  confirm "Erledigt?" "Done?" yes || start=no
}

# Where a program on this machine is found from inside the container of Kirja.
this_machine() {
  case ${engine:-$(value KIRJA_ENGINE)} in podman | compose) echo host.containers.internal; return ;; esac
  if is_mac || is_windows; then echo host.docker.internal; return; fi
  gateway=$(docker network inspect bridge -f '{{(index .IPAM.Config 0).Gateway}}' 2> /dev/null || true)
  case $gateway in *.*.*.*) ;; *) gateway=172.17.0.1 ;; esac
  echo "$gateway"
}

# Sets $base, and in $wants_key whether a key is needed: yes, maybe or no.
ask_model_server() {
  ollama=http://$(this_machine):11434/v1
  openrouter=https://openrouter.ai/api/v1
  gemini=https://generativelanguage.googleapis.com/v1beta/openai
  mistral=https://api.mistral.ai/v1
  scaleway=https://api.scaleway.ai/v1
  ionos=https://openai.inference.de-txl.ionos.com/v1
  ovh=https://oai.endpoints.kepler.ai.cloud.ovh.net/v1
  case $base in
    '' | "$ollama") preset=1 ;;
    "$openrouter") preset=2 ;;
    "$gemini") preset=3 ;;
    "$mistral") preset=4 ;;
    "$scaleway") preset=5 ;;
    "$ionos") preset=6 ;;
    "$ovh") preset=7 ;;
    *) preset=8 ;;
  esac
  choose "Welcher Anbieter?" "Which provider?" $preset \
    "$(text "Ollama auf diesem Rechner, ohne Schlüssel" "Ollama on this machine, without a key")" \
    OpenRouter "Google Gemini" Mistral Scaleway IONOS OVHcloud \
    "$(text "Andere Adresse" "Another address")"
  before=$base
  wants_key=yes
  case $answer in
    1)
      base=$ollama
      wants_key=no
      is_mac || is_windows ||
        say "Ollama muss dafür mit OLLAMA_HOST=0.0.0.0 laufen, sonst erreicht Kirja es nicht. Sperr Port 11434 dann in der Firewall für andere, Ollama fragt nach keinem Passwort." \
          "Ollama has to run with OLLAMA_HOST=0.0.0.0 for this, otherwise Kirja cannot reach it. Then close port 11434 to others in the firewall, Ollama asks for no password." ;;
    2) base=$openrouter ;;
    3) base=$gemini ;;
    4) base=$mistral ;;
    5) base=$scaleway ;;
    6) base=$ionos ;;
    7) base=$ovh ;;
    8)
      wants_key=maybe
      while :; do
        ask "Adresse des Modellservers, meist mit /v1 am Ende" \
          "Address of the model server, mostly with /v1 at the end" "$base"
        case $answer in *' '*) ;; http://?* | https://?*) break ;; esac
        say "Bitte mit http:// oder https:// beginnen." "Please start with http:// or https://."
      done
      base=$answer ;;
  esac
  # The key of one provider must never reach another.
  if [ "$base" != "$before" ]; then key=; model=; store AI_MODEL_FAST ''; fi
  # The one Kirja was tested with there.
  [ "$base" != "$scaleway" ] || model=${model:-mistral-medium-3.5-128b}
}

# Names from the list of models a provider sends, without those that cannot read pictures or
# answer in text, as far as the list or the name tells.
model_names() {
  LC_ALL=C awk '
    function finish() { if (id != "" && !unfit && !seen[id]++) print id; id = ""; unfit = 0 }
    BEGIN { RS = "\"" }
    value { finish(); id = $0; sub(/^models\//, "", id); value = 0; next }
    wanted != "" {
      if ($0 == wanted) wanted = ""
      else if ($0 ~ /\]/) { unfit = 1; wanted = "" }
      next
    }
    /^[ \t\r\n]*:/ {
      no = $0 ~ /^[ \t\r\n]*:[ \t\r\n]*false/
      if (key == "id" && $0 ~ /^[ \t\r\n]*:[ \t\r\n]*$/) value = 1
      # OpenRouter and Scaleway
      if (key ~ /^(in|out)put_modalities$/ && $0 ~ /\[/) {
        if ($0 ~ /\]/) unfit = 1; else wanted = key ~ /^in/ ? "image" : "text"
      }
      # Mistral
      if (no && (key == "vision" || key == "completion_chat")) unfit = 1
      # Anthropic, everything Kirja sends to Claude
      if (key == "supported") { if (no && needed) unfit = 1; needed = 0 }
      if (key == "medium" || key == "image_input" || key == "structured_outputs") needed = 1
      key = ""
      next
    }
    { key = $0 }
    END { finish() }
  ' | grep -viE 'embed|whisper|tts|speech|audio|transcri|moderation|rerank|realtime|dall-e|image|veo|sora|lyria|diffusion|flux|guard|ocr|bge-|babbage|davinci|gpt-3|modelperm-|:batch$' || true
}

# Sets $models and $status, 200 when the provider sent a list.
load_models() {
  header="Authorization: Bearer $key"
  case $provider in
    anthropic)
      header="x-api-key: $key"
      from="${base:-https://api.anthropic.com}/v1/models?limit=1000&lifecycle%5B%5D=active" ;;
    openai) from=${base:-https://api.openai.com/v1}/models ;;
    *) from=${base%/}/models ;;
  esac
  # The address in $base is the one from inside the container.
  [ $wants_key != no ] || from=http://127.0.0.1:11434/v1/models
  # The key comes from the input, so that it does not show up in the list of processes.
  reply=$({
    # OpenRouter would send other names with it.
    [ $provider != anthropic ] || echo "anthropic-version: 2026-10-21"
    [ -z "$key" ] || printf '%s\n' "$header"
  } | curl -s --connect-timeout 5 --max-time 30 -H @- -w '\n%{http_code}' "$from" 2> /dev/null || true)
  status=$(printf '%s\n' "$reply" | tail -n 1)
  models=
  [ "$status" != 200 ] || models=$(printf '%s\n' "$reply" | sed '$d' | model_names)
}

# ask_model "model for Enter", sets $model
ask_model() {
  preset=$1
  say "Die Liste der Modelle wird geholt." "Getting the list of models."
  load_models
  while [ $wants_key != no ]; do
    case $status in 400 | 401 | 403) ;; *) break ;; esac
    say "Der Anbieter nimmt den Schlüssel nicht an." "The provider does not accept the key."
    confirm "Noch einmal eingeben?" "Enter it again?" yes || break
    ask_secret "Schlüssel" "Key" "$key"
    key=$answer
    load_models
  done

  if [ -n "$models" ]; then
    say "Welches Modell? Es muss Bilder lesen können." "Which model? It has to read pictures."
    found=$models
    list=yes
    while :; do
      count=$(printf '%s\n' "$found" | wc -l | tr -d ' ')
      if [ $list = yes ]; then
        printf '%s\n' "$found" | awk 'NR <= 20 { printf "  %2d  %s\n", NR, $0 }'
        echo "   0  $(text "Anderen Namen eintippen" "Type another name")"
        [ "$count" -le 20 ] ||
          say "Das sind 20 von $count. Such mit einem Teil des Namens." \
            "These are 20 of $count. Search with a part of the name."
      fi
      list=no
      ask "Zahl oder Teil des Namens" "Number or part of the name" "$preset"
      case $answer in
        '') continue ;;
        0) break ;;
        "$preset") model=$answer; return ;;
        *[!0-9]*) ;;
        *)
          model=$(printf '%s\n' "$found" | awk -v n="$answer" 'NR == n && NR <= 20')
          [ -z "$model" ] || return 0
          say "Diese Zahl steht nicht in der Liste." "This number is not in the list."
          continue ;;
      esac
      if printf '%s\n' "$models" | grep -qxF -- "$answer"; then model=$answer; return; fi
      matches=$(printf '%s\n' "$models" | grep -iF -- "$answer" || true)
      if [ -n "$matches" ]; then
        found=$matches
        list=yes
      else
        say "Kein Modell in der Liste heißt so. Mit 0 gibst du einen eigenen Namen ein." \
          "No model in the list has this name. Type 0 to enter a name of your own."
      fi
    done
  elif [ $wants_key = no ]; then
    say "Ollama läuft gerade nicht oder hat noch kein Modell." \
      "Ollama is not running or has no model yet."
  else
    say "Der Anbieter hat keine Liste geschickt." "The provider sent no list."
  fi
  model=
  while [ -z "$model" ]; do
    ask "Name des Modells" "Name of the model" "$preset"
    model=$answer
  done
}

ask_ai() {
  current=$(value AI_PROVIDER)
  case $current in
    anthropic) preset=2 ;;
    openai) preset=3 ;;
    openai-compatible) preset=4 ;;
    *) preset=1 ;;
  esac
  choose "Welche KI soll Kirja benutzen?" "Which AI should Kirja use?" $preset \
    "$(text Keine None)" "Claude (Anthropic)" OpenAI \
    "$(text "Anderer Anbieter oder eigener Modellserver" "Another provider or a model server of your own")"
  case $answer in
    1) provider=none ;;
    2) provider=anthropic ;;
    3) provider=openai ;;
    4) provider=openai-compatible ;;
  esac
  key=$(value AI_API_KEY)
  base=$(value AI_BASE_URL)
  model=$(value AI_MODEL)
  # Models and addresses of one provider mean nothing to another.
  if [ "$provider" != "$current" ]; then key=; base=; model=; store AI_MODEL_FAST ''; fi
  case $provider in
    none) wants_key=no ;;
    openai-compatible) ask_model_server ;;
    *) wants_key=yes ;;
  esac
  case $wants_key in
    yes)
      while :; do
        ask_secret "Schlüssel" "Key" "$key"
        key=$answer
        [ -z "$key" ] || break
      done ;;
    maybe)
      ask_secret "Schlüssel, leer ohne" "Key, empty for none" "$key"
      key=$answer ;;
  esac
  case $provider in
    none) ;;
    anthropic)
      standard=claude-sonnet-5-5
      ask_model "${model:-$standard}"
      # Left empty, a later version of Kirja can bring a newer one.
      [ "$model" != $standard ] || model= ;;
    *) ask_model "$model" ;;
  esac
  store AI_PROVIDER "$provider"
  store AI_API_KEY "$key"
  store AI_BASE_URL "$base"
  store AI_MODEL "$model"
}

ask_messages() {
  current=$(value NOTIFY_SERVICE)
  current=${current:-ntfy}
  [ -n "$(value NOTIFY_URL)" ] || current=none
  case $current in
    none) preset=1 ;;
    gotify) preset=3 ;;
    discord) preset=4 ;;
    slack) preset=5 ;;
    *) preset=2 ;;
  esac
  choose "Wohin gehen Meldungen bei Problemen?" "Where do messages about problems go?" $preset \
    "$(text Nirgends Nowhere)" ntfy Gotify Discord Slack
  case $answer in
    1) service=none ;;
    2) service=ntfy ;;
    3) service=gotify ;;
    4) service=discord ;;
    5) service=slack ;;
  esac
  url=$(value NOTIFY_URL)
  token=$(value NOTIFY_TOKEN)
  if [ "$service" != "$current" ]; then url=; token=; fi
  if [ "$service" = none ]; then
    store NOTIFY_URL ''
    store NOTIFY_TOKEN ''
    return
  fi
  case $service in
    ntfy)
      # Whoever knows the name of a topic can read it.
      url=${url:-https://ntfy.sh/kirja-$(random 8)}
      say "Abonnier diese Adresse in der App ntfy. Ein eigener Server geht auch." \
        "Subscribe to this address in the ntfy app. A server of your own works too." ;;
    gotify) say "Zum Beispiel https://gotify.example.com/message, mit dem Token einer App." \
      "For example https://gotify.example.com/message, with the token of an app." ;;
    *) say "Die Adresse des Webhooks aus den Einstellungen des Kanals." \
      "The address of the webhook from the settings of the channel." ;;
  esac
  while :; do
    ask "Adresse" "Address" "$url"
    case $answer in *' '*) ;; http://?* | https://?*) break ;; esac
  done
  url=$answer
  case $service in ntfy | gotify)
    ask_secret "Token, leer ohne" "Token, empty for none" "$token"
    token=$answer ;;
  *) token= ;; esac
  store NOTIFY_SERVICE "$service"
  store NOTIFY_URL "$url"
  store NOTIFY_TOKEN "$token"
  store NOTIFY_LANGUAGE "$(text de en)"
}

# Without this, Podman of a normal user stops with the last sign-out and does not start again.
offer_linger() {
  if [ "$engine" = compose ]; then
    say "Nach einem Neustart dieses Rechners: ./kirja.sh start" \
      "After a restart of this machine: ./kirja.sh start"
    return 0
  fi
  ! is_root && command -v loginctl > /dev/null || return 0
  [ "$(loginctl show-user "$(id -un)" -p Linger 2> /dev/null)" != Linger=yes ] || return 0
  if [ $questions = yes ] &&
    confirm "Soll Kirja auch nach einem Neustart laufen, ohne dass du dich anmeldest?" \
      "Should Kirja also run after a restart, without you signing in?" yes; then
    loginctl enable-linger ||
      say "Das hat nicht geklappt: sudo loginctl enable-linger $(id -un)" \
        "That did not work: sudo loginctl enable-linger $(id -un)"
  else
    say "Kirja läuft nur, solange du angemeldet bist. Ändern: loginctl enable-linger" \
      "Kirja only runs while you are signed in. To change it: loginctl enable-linger"
  fi
}

if [ $questions = yes ]; then
  [ $only != all ] || ask_address
  [ $only = messages ] || ask_ai
  [ $only != messages ] || ask_messages
fi

say "Gespeichert in .env. Bewahr die Datei gut auf, sie enthält die Schlüssel." \
  "Saved in .env. Keep the file safe, it holds the keys."
if [ $start = no ]; then
  say "Starten: ./setup.sh --defaults" "To start: ./setup.sh --defaults"
  exit 0
fi

# Changing only one part needs no other image.
[ $only != all ] && is_healthy || get_image
start_app
wait_until_healthy
[ "$engine" = docker ] || offer_linger

if [ $questions = yes ] && [ $only = all ] && can_schedule && ! is_scheduled &&
  confirm "Soll jede Nacht ein Backup entstehen?" "Should a backup be made every night?" yes; then
  ./kirja.sh schedule
fi

address=$(value PUBLIC_URL)
echo
say "Kirja läuft: $address" "Kirja is running: $address"
say "Das erste Konto wird Admin, leg es am besten gleich an." \
  "The first account becomes the admin, so create it right away."
say "Backup, Update und mehr: ./kirja.sh" "Backup, update and more: ./kirja.sh"

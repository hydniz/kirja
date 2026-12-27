# Install Kirja, for assistants

Kirja is a recipe and cooking journal that runs on the person's own machine. This page is for an assistant that may run commands there. People find the longer guide at <https://github.com/hydniz/kirja/blob/main/docs/INSTALL.md>.

## Ask the person first

1. **Where should Kirja be reachable?** Only on this machine (the default, `http://localhost:3000`), in the home network, or under a domain with https. Browsers keep recipes offline only over https or on `localhost`.
2. **May Docker or Podman be installed**, if neither is there? That usually needs admin rights.

Do not open ports, change a router or DNS, or put Kirja on the internet without a clear yes. Do not create the first account and do not ask for its password: the person does that in the browser. Never print or copy `.env`, it holds the secrets.

## Check the machine

```sh
docker compose version || podman --version
command -v curl tar
```

One of Docker with compose or Podman 4.4 and newer is enough. If both are missing, follow <https://docs.docker.com/engine/install>, or install Podman with the package manager of the system. On Linux, `docker info` has to work without `sudo` for the user who installs Kirja.

## Install for this machine only

Linux and macOS, without questions:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/hydniz/kirja/main/install.sh)" kirja --defaults
```

This puts Kirja into the folder `kirja` below the current one, creates `.env` with new secrets, gets or builds the image, starts everything and waits until Kirja answers. Without a finished image for the machine it is built there, which takes several minutes. Give the command enough time, at least 20 minutes, and do not start it twice.

`KIRJA_FOLDER` chooses another folder and `KIRJA_VERSION` a tag instead of `main`.

Windows, in PowerShell. This one asks questions, so let the person run it:

```powershell
irm https://raw.githubusercontent.com/hydniz/kirja/main/install.ps1 | iex
```

## Install with a domain and https

The domain has to lead to this machine, and ports 80 and 443 have to reach it. Write the settings first, then start:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/hydniz/kirja/main/install.sh)" kirja --no-start
cd kirja
```

Change these lines in `.env` and leave the others as they are:

```
PUBLIC_URL=https://kirja.example.com
COMPOSE_PROFILES=https
TRUST_PROXY=true
```

```sh
./setup.sh --defaults
```

With `COMPOSE_PROFILES=https` Kirja gets the certificate itself. If a proxy with https is running already, leave that line empty and point the proxy to port 3000. There are examples for Caddy, nginx and Traefik in `docker/examples`.

For the home network without https, set only `PUBLIC_URL`, for example to `http://192.168.1.20:3000`.

## Check the result

```sh
cd kirja
./kirja.sh status
curl -fsS http://localhost:3000/api/health
```

The second command answers with JSON and status 200 when the server and its database work. If not, `./kirja.sh logs` names the reason, often a wrong value in `.env`.

| What you see                     | What helps                                                            |
| -------------------------------- | --------------------------------------------------------------------- |
| Port is already in use           | Another `PORT` in `.env`, the same one in `PUBLIC_URL`, then start    |
| Building stops without a reason  | Too little memory. Free some, or add swap after asking                |
| `password authentication failed` | `POSTGRES_PASSWORD` was changed. Put the old value back from a backup |
| No certificate                   | The domain or the ports 80 and 443 do not lead to this machine yet    |

After a change in `.env` run `./kirja.sh start`.

## Tell the person at the end

1. Open the address and create the first account right away, because it becomes the admin. Until then anybody who reaches the address could do that.
2. `./kirja.sh schedule` makes a backup every night. Offer to run it.
3. `./kirja.sh update` makes a backup and gets the newest version, `./kirja.sh stop` and `./kirja.sh start` do what they say.
4. AI is off. `./setup.sh ai` asks for a provider and a key. The person enters the key, not you.
5. `./kirja.sh remove` takes Kirja away and keeps recipes and photos.

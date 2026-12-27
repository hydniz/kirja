# Installing Kirja

[Deutsch](INSTALL.de.md)

You need a machine that stays on, and either Docker or Podman. With a finished image Kirja runs after a minute or two. Building the image takes a few minutes longer and needs more memory.

| Your machine                | Use                                                         |
| --------------------------- | ----------------------------------------------------------- |
| Linux with Docker           | [The setup script](#the-setup-script)                       |
| Linux with Podman           | [The setup script](#the-setup-script), it uses systemd      |
| Mac                         | [The setup script](#the-setup-script) in the Terminal       |
| Windows                     | [The script for Windows](#windows) in PowerShell            |
| Raspberry Pi and other ARM  | The setup script. There is no finished image, it builds one |
| NAS, Portainer and the like | [Only the compose file](#only-the-compose-file)             |

## Docker or Podman

Skip this when one of them is there. Both work equally well. When neither is, the setup script offers to install one: Docker Desktop with Homebrew on a Mac, Podman with the package manager on Linux. By hand:

- Docker: follow <https://docs.docker.com/engine/install>. The compose plugin has to be included.
- Podman: `sudo apt install podman` on Debian and Ubuntu, `sudo dnf install podman` on Fedora. From version 4.4 it needs nothing else, older ones also need `podman-compose`.

## The setup script

One command downloads Kirja into the folder `kirja` and starts the setup:

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/hydniz/kirja/main/install.sh)"
```

With a clone of the code, run `./setup.sh` in its folder instead.

The script asks for three things:

1. **The address.** To try it, press Enter for `http://localhost:3000`. For phones and other computers see [Which address](#which-address).
2. **The certificate**, for an address with https.
3. **AI.** Type the number of a provider, or press Enter for none. `./setup.sh ai` asks again later.

Then it creates the secrets, gets the image, starts everything and waits until Kirja answers. Open the address and create the first account right away, because it becomes the admin.

Nothing breaks when the script runs again. Your answers are the defaults, and secrets are never replaced.

## Windows

In PowerShell:

```powershell
irm https://raw.githubusercontent.com/hydniz/kirja/main/install.ps1 | iex
```

The script needs WSL with a Linux such as Ubuntu, and Docker Desktop. It installs what is missing after asking you. Windows may want a restart in between, then run the same command again, it goes on where it stopped. After that come the same questions as everywhere else.

- The [everyday commands](#everyday-commands) work in every terminal, without `./` and `.sh`: `kirja status`, `kirja backup`, `kirja update`.
- `kirja schedule` uses the task scheduler of Windows. A computer that is off at night catches up later. You have to be signed in.
- Kirja lives in the folder `kirja` of the Linux user. The Explorer shows it under `\\wsl$`. Folders of Windows are below `/mnt/c`, for example `kirja backup /mnt/c/Backups`.
- Let Docker Desktop start when you sign in (Settings, General), then Kirja is back after a restart.

## Which address

| Address                     | Works for                         | You need                                      |
| --------------------------- | --------------------------------- | --------------------------------------------- |
| `http://localhost:3000`     | Browser on this machine           | Nothing                                       |
| `http://192.168.1.20:3000`  | Apps in the home network          | The address of the machine in the network     |
| `https://kirja.example.com` | All browsers and apps, everywhere | A domain and a certificate, see the next part |

Browsers only allow Kirja to keep recipes offline over https, or on `localhost`. That is a rule of the browsers.

### Https with a domain

Let the domain point to your internet connection, and forward ports 80 and 443 of the router to this machine. Answer yes when the script asks whether Kirja should get the certificate. It then runs Caddy, which gets the certificate from Let's Encrypt and renews it.

### Https with a proxy you have

Answer no, and point the proxy to the port. There are examples for Caddy, nginx and Traefik in `docker/examples`.

### Without opening the router

A VPN works well: only your own devices reach Kirja. [Tailscale](https://tailscale.com/kb/1312/serve) can also provide the https address. Run `tailscale serve --bg 3000`, enter the address it prints in `./setup.sh`, and answer no to the certificate.

## Everyday commands

They are the same for Docker and Podman.

| Command                       | What it does                                      |
| ----------------------------- | ------------------------------------------------- |
| `./kirja.sh status`           | Says whether Kirja runs and can be reached        |
| `./kirja.sh start`            | Starts it, also after a change in `.env`          |
| `./kirja.sh stop`             | Stops it                                          |
| `./kirja.sh logs`             | Shows the messages of the server                  |
| `./kirja.sh backup`           | Saves database, photos and `.env` in `backups`    |
| `./kirja.sh restore <folder>` | Puts a backup back                                |
| `./kirja.sh schedule`         | Makes a backup every night                        |
| `./kirja.sh copy <place>`     | Copies the backups of the night to a second place |
| `./kirja.sh check <folder>`   | Says whether a backup can be restored             |
| `./kirja.sh password <email>` | Makes a link to choose a new password             |
| `./setup.sh messages`         | Sets up messages about problems                   |
| `./kirja.sh update`           | Backs up, gets the newest version and starts it   |
| `./kirja.sh remove`           | Removes the containers. Recipes and photos stay   |

`./kirja.sh schedule /mnt/backups` makes a backup every night at 3, in the folder `nightly` below the one you name (without a name, below `backups`). The last 14 are kept, backups made by hand are never deleted. `./kirja.sh schedule off` ends it. This uses `cron` and only works while the machine is on. On a Mac, do not keep Kirja in Documents, Desktop or Downloads, macOS does not let `cron` in there. Without `cron`, let another scheduler run `./kirja.sh nightly`.

Every backup of the night is restored into a separate database for a test. `./kirja.sh copy /mnt/usb` or `./kirja.sh copy you@nas.example.com:backups` also copies it to another disk or another machine, `./kirja.sh copy off` ends that. For ssh, the user who runs `cron` needs a key without a password.

`./setup.sh messages` asks for ntfy, Gotify, Discord or Slack. You then get a message when a backup fails, space runs out, AI does not work or an AI limit is close, and once a month a short report.

Backups contain the keys from `.env`, so keep them private. A broken disk takes the backups on it along, so use a second place.

Admins see in the app, under Settings, Server admin, when the last backup was made, how much space is left, whether something went wrong and whether AI works.

When Kirja came through the installer and you build the image yourself, run the installer again before `./kirja.sh update`. It brings the new code and keeps `.env`.

## Moving to another machine

1. `./kirja.sh backup` on the old machine, then copy the new folder in `backups` to the new one.
2. Get Kirja on the new machine without starting it. Copy the file `env` from the backup to `.env` in the folder of Kirja, so that everyone stays signed in.
3. Remove the value of `KIRJA_ENGINE` in `.env` if the new machine uses the other container program.
4. `./setup.sh --defaults`, then `./kirja.sh restore <folder>`.

## Only the compose file

For Portainer, a NAS or by hand. This needs a finished image, for example `ghcr.io/hydniz/kirja:latest`.

1. Take [docker-compose.yml](../docker-compose.yml) as it is.
2. Set these variables, in `.env` next to it or in the form of your tool:

```
KIRJA_IMAGE=ghcr.io/hydniz/kirja:latest
AUTH_SECRET=        (openssl rand -hex 32)
POSTGRES_PASSWORD=  (openssl rand -hex 24)
PUBLIC_URL=https://kirja.example.com
TRUST_PROXY=true
```

3. Start it, by hand with `docker compose up -d`.

`TRUST_PROXY=true` is only right behind a proxy with https. All other variables are explained in [.env.example](../.env.example).

## Podman in detail

`setup.sh` writes units for systemd into `~/.config/containers/systemd`, or `/etc/containers/systemd` as root. Kirja then belongs to the system like any other service:

```sh
systemctl --user status kirja
```

- The script offers to keep Kirja running when you are not signed in (`loginctl enable-linger`).
- Ports below 1024 need permission. The script says how when it needs 80 and 443.
- `./setup.sh --with compose` uses `podman-compose` instead. After a restart of the machine you then start Kirja yourself with `./kirja.sh start`.
- The data is in the same volumes both ways, `kirja_postgres` and `kirja_media`. To switch, run `./kirja.sh remove`, then `./setup.sh --with podman` or `--with compose`.

## When something does not work

| What you see                                            | What helps                                                                                                                                                                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker does not answer                                  | On Linux start it with `sudo systemctl enable --now docker`, or add yourself to the group `docker`. On Mac and Windows open Docker Desktop. On Windows also turn on your Linux there under Resources, WSL integration |
| `port is already allocated` or `address already in use` | Choose another port in `./setup.sh`                                                                                                                                                                                   |
| Kirja does not answer                                   | `./kirja.sh logs`. It names a wrong value in `.env`                                                                                                                                                                   |
| The browser says that Kirja needs https                 | Use `localhost` or an address with https, see [Which address](#which-address)                                                                                                                                         |
| The app on the phone finds no server                    | `localhost` is the phone itself there. Enter the address of the server                                                                                                                                                |
| No certificate                                          | The domain has to lead to your connection, and ports 80 and 443 to this machine                                                                                                                                       |
| Building stops without a reason                         | Often too little memory. Use a finished image                                                                                                                                                                         |
| `password authentication failed`                        | `POSTGRES_PASSWORD` was changed. Put the old value back, it is in every backup                                                                                                                                        |

More about running a server is in [Self-hosting](SELF_HOSTING.md).

## Removing it for good

`./kirja.sh remove` keeps the data. To delete the recipes and photos of everyone as well, remove the volumes with `docker volume rm kirja_postgres kirja_media kirja_caddy`, or the same with `podman`. This cannot be undone.

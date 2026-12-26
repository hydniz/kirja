# Security

## What Kirja protects against

Kirja is a self-hosted app for a few households and may be reachable from the internet. The realistic threats are guessed passwords, access to other households' data, malicious uploads, requests into the internal network, leaked secrets and outdated dependencies.

## In place today

- The server refuses to start with a missing, short or example secret.
- Passwords are hashed with Argon2id, need ten characters and must not be on a list of common ones.
- Failed sign-ins slow down per address and per account. The answer never tells whether an account exists.
- Access tokens last 15 minutes. Refresh tokens work once, and using an old one again ends the session.
- Browsers keep the session in httpOnly cookies, and changing requests from other sites are refused. Apps keep tokens in the secure storage of the system.
- One module decides who may read and write what. Sync, photos and all other routes ask it, and tests try every table as a stranger.
- Photos are checked by content, encoded anew without location data, stored under random names and only served to people who may see the recipe.
- Invites are random, limited in uses and expire after seven days unless chosen otherwise.
- Logs contain events and ids, no addresses, tokens or recipe content.
- `setup.sh` creates the secrets on the machine and writes them to a file only its owner can read. Backups made with `kirja.sh` contain that file and are also only readable by their owner.
- The server contacts nobody by itself. The check for updates is off until an admin turns it on, sends no data and never installs anything.
- Links and codes that name a server only fill in its address, nobody is connected without confirming it.
- Strict content security policy, no framing, no external resources.
- The URL import resolves names itself and refuses private, loopback, link-local and metadata addresses, after every redirect too, with limits on redirects, size and time.
- AI keys stay on the server. AI tasks have a daily limit per person and at most three open at a time, and text from pages or users is passed to the model as data inside tags.
- The container runs without root, and the database is not published to the host.
- CI audits dependencies and scans the history for secrets. Package install scripts are blocked unless listed.

## Out of scope on purpose

End-to-end encryption, own cryptography, roles beyond admin, household owner and member, certificate pinning, and a web application firewall.

## Reporting

Please use the private vulnerability reporting of the repository on GitHub, not a public issue.

# Settings

All settings are environment variables in `.env`. `./setup.sh` asks for the important ones, and every one is explained in [.env.example](../.env.example). After a change by hand, `./kirja.sh start` applies it.

| Variable                           | Default                 | Meaning                                                        |
| ---------------------------------- | ----------------------- | -------------------------------------------------------------- |
| `AUTH_SECRET`                      | none, required          | Signs sessions, at least 32 characters                         |
| `POSTGRES_PASSWORD`                | none, required          | Password of the bundled database                               |
| `PUBLIC_URL`                       | `http://localhost:3000` | Address people open Kirja with                                 |
| `PORT`                             | `3000`                  | Port on the host                                               |
| `KIRJA_IMAGE`                      | empty                   | Finished image to run. Empty builds it from this folder        |
| `COMPOSE_PROFILES`                 | empty                   | `https` lets Kirja get a certificate for `PUBLIC_URL`          |
| `TRUST_PROXY`                      | `false`                 | `true` behind a reverse proxy, and only then                   |
| `SERVER_NAME`                      | `Kirja`                 | Name of the server until an admin changes it in the app        |
| `REGISTRATION_MODE`                | `invite`                | `invite`, `open` or `closed` until an admin changes it         |
| `MAX_UPLOAD_MB`                    | `15`                    | Largest photo                                                  |
| `MAX_IMPORT_MB`                    | `2048`                  | Largest file with exported data                                |
| `COLLECTIONS_ENABLED`              | `true`                  | Whether the recipe collection is shown                         |
| `COLLECTION_PATHS`                 | `/app/collection`       | Folders with collections, separated by commas                  |
| `UPDATE_REPOSITORY`                | set in the image        | GitHub repository to look for updates in, as `owner/name`      |
| `EXCHANGE_RATES`                   | `true`                  | Ask the European Central Bank for rates when prices need them  |
| `BARCODE_LOOKUP`                   | `true`                  | Ask Open Food Facts what a scanned barcode is                  |
| `NOTIFY_SERVICE`                   | `ntfy`                  | `ntfy`, `gotify`, `discord` or `slack`, for messages to admins |
| `NOTIFY_URL`                       | empty                   | Address of the topic or webhook                                |
| `NOTIFY_TOKEN`                     | empty                   | Key for ntfy or Gotify, where they need one                    |
| `NOTIFY_LANGUAGE`                  | `en`                    | `de` or `en`                                                   |
| `BACKUP_COPY_TO`                   | empty                   | Second place for backups, set by `./kirja.sh copy`             |
| `AI_PROVIDER`                      | `none`                  | `anthropic`, `openai`, `openai-compatible` or `none`           |
| `AI_API_KEY`                       | empty                   | Key of the provider. It never leaves the server                |
| `AI_BASE_URL`                      | empty                   | Address of a local or compatible model server                  |
| `AI_MODEL`                         | `claude-sonnet-5-5`     | Model for recipes, required for all providers but `anthropic`  |
| `AI_MODEL_FAST`                    | `claude-haiku-5-5`      | Model for small tasks, otherwise `AI_MODEL`                    |
| `AI_MAX_REQUESTS_PER_USER_PER_DAY` | `100`                   | AI tasks per person and day                                    |

Without Docker Compose the server also needs `DATABASE_URL` (Postgres), `MEDIA_ROOT` for photos and `WEB_ROOT` with the built web app.

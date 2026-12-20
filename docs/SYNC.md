# Sync

The app reads and writes only its local SQLite database. A sync worker exchanges rows with the server in the background. This document describes how, and why it ends in the same state everywhere.

## Rows

Every synced row has these columns:

| Column                     | Meaning                                                       |
| -------------------------- | ------------------------------------------------------------- |
| `id`                       | UUIDv7, made by the device that creates the row               |
| `created_at`, `updated_at` | Milliseconds since 1970, for people, not for decisions        |
| `hlc`                      | Hybrid logical clock of the last write, decides conflicts     |
| `field_hlc`                | Clock per field, only in tables that merge by field           |
| `deleted_at`               | Set when the row was deleted. Deleted rows stay as tombstones |
| `server_rev`               | Revision the server gave the row, 0 until it was accepted     |

## Clocks

A stamp looks like `00001766250000000-00003-a1b2c3d4e5f6` and sorts as text: wall time, a counter for writes in the same millisecond, the device. A device never issues a stamp that is older than one it has seen, so a change made after reading another one always wins over it.

Wrong clocks are handled in two places. Devices correct their clock with the time the server reports. The server replaces stamps that are more than five minutes ahead of its own clock, otherwise such a row would win for years.

## Merging

`mergeRows` in `packages/core` runs on both sides. The result does not depend on the order in which rows arrive.

| Strategy | Tables                       | Rule                                                                         |
| -------- | ---------------------------- | ---------------------------------------------------------------------------- |
| append   | versions, cook sessions      | Content never changes after the first write. A delete can be added and stays |
| row      | most tables                  | The write with the newer clock replaces the row                              |
| field    | shopping items, pantry items | The newer clock wins for every field on its own                              |

With merging by field, one person can check off the milk while another changes the amount.

## Writing on the device

A change and its entry in `outbox` are written in one transaction. The outbox has one entry per row. It keeps the clock of the last change. Entries are sent in the order of the tables in the model, where parents come before their children, and within a table in the order of the first change.

## A sync run

A run starts when the app opens or comes to the front, when the network is back, shortly after a change and once a minute.

1. **Pull.** `GET /api/sync/pull?cursor=&epoch=` returns rows with a higher revision that the user may see, in pages of 500. Rows without local changes are replaced, others are merged.
2. **Push.** `POST /api/sync/push` sends up to 200 rows from the outbox as they are now. The server validates each one, asks the policy module, merges it and answers with the stored row. One refused row does not affect the others.
3. **Photos.** Files are uploaded once their row is on the server.
4. **Pull** again if anything was sent.

An outbox entry is only removed if its clock is still the one that was sent. A change made during the push stays in the outbox. If the answer gets lost, the same rows are sent again, which changes nothing.

A refused change is undone on the device. The refused row is kept in `rejected_changes`, and the settings show it.

`wait=` on a pull keeps the request open for up to 30 seconds until something changes. The shared shopping list uses this.

## Access

Visibility is decided on every pull and never stored on the rows.

- **Gaining access.** Someone who joins a household needs rows that are older than their cursor. The server raises the epoch of the user, and the next pull starts at 0. When a recipe moves to another library, all of its rows get new revisions.
- **Losing access.** The server writes an entry to `revocations`. The device removes the household, library or recipe with everything in it. Entries for access that was gained back are skipped.

## Restored backups

After a restore, the server knows fewer revisions than the devices. It recognizes a cursor from the future and starts over. The device then puts every row with a higher revision back into the outbox. What was lost on the server comes back from the devices.

## Upgrades

Servers ignore fields they do not know, devices ignore unknown tables. When an app update adds columns, the device resets its cursor once and fetches all rows again.

## Tests

- `packages/core/src/sync/merge.test.ts`: merge rules, clocks
- `apps/server/test/sync.test.ts`, `access.test.ts`: server side, paging, access
- `apps/app/test/sync.test.ts`: complete devices against the server code, with lost answers, days offline, wrong clocks and a restored backup

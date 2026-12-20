# Security

## What Kirja protects against

Kirja is a self-hosted app for a few households and may be reachable from the internet. The realistic threats are guessed passwords, access to other households' data, malicious uploads, requests into the internal network, leaked secrets and outdated dependencies.

## In place today

- The server refuses to start with a missing, short or example secret.
- Strict content security policy, no framing, no external resources.
- The container runs without root, and the database is not published to the host.
- CI audits dependencies and scans the history for secrets. Package install scripts are blocked unless listed.

## Out of scope on purpose

End-to-end encryption, own cryptography, roles beyond admin, household owner and member, certificate pinning, and a web application firewall.

## Reporting

Please use the private vulnerability reporting of the repository on GitHub, not a public issue.

# Known issues

- `docker build` with Podman uses the OCI format by default, which drops the health check. Use `podman build --format docker`.

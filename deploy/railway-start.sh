#!/bin/sh
set -eu

# Railway mounts volumes as root. Drop privileges before running Express.
if [ "$(id -u)" -eq 0 ]; then
  chown 1000:1000 /data
  exec setpriv --reuid=1000 --regid=1000 --init-groups node --use-env-proxy server.js
fi
exec node --use-env-proxy server.js

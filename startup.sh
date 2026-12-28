#!/bin/sh
set -e
node prisma-cli/node_modules/prisma/build/index.js migrate deploy

# Docker sets HOSTNAME to the container id, and server.js would listen only there
export HOSTNAME=0.0.0.0
exec node server.js

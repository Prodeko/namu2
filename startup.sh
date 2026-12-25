#!/bin/sh
set -e
pnpm prisma migrate deploy
exec node_modules/.bin/next start

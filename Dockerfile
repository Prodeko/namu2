FROM node:24-alpine AS base
WORKDIR /usr/src/app
# Prisma picks its engine by the installed OpenSSL version
RUN apk add --no-cache openssl
ENV NEXT_TELEMETRY_DISABLED=1


FROM base AS build
RUN npm install -g pnpm@11.6.0

# Install node_modules. The postinstall script generates the Prisma client.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

# startup.sh runs migrations, but the standalone build doesn't include the
# Prisma CLI. Collect it and its dependencies at the versions in the lockfile.
RUN mkdir -p /prisma-cli/node_modules/.pnpm \
  && cd node_modules/.pnpm \
  && cp -a prisma@* @prisma+config@* @prisma+debug@* @prisma+engines* \
    @prisma+fetch-engine@* @prisma+get-platform@* esbuild* @esbuild* \
    /prisma-cli/node_modules/.pnpm/ \
  && cd /prisma-cli/node_modules \
  && ln -s .pnpm/prisma@*/node_modules/prisma prisma

COPY . .
RUN pnpm test

# NEXT_PUBLIC environment variables cannot be provided
# at runtime, therefore they are inserted at build time.
ARG NEXT_PUBLIC_STRIPE_TESTMODE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_AZURE_BLOB_CONTAINER_NAME
ARG NEXT_PUBLIC_URL_PROD

# The server's secrets don't exist at build time. They are validated when the
# server starts, see src/instrumentation.ts. The build doesn't connect to a
# database, but the database URL has to be well-formed.
RUN SKIP_ENV_VALIDATION=true \
  DATABASE_URL=postgres://unused:unused@localhost:5432/unused \
  pnpm build


FROM base
ENV NODE_ENV=production
COPY --from=build /prisma-cli ./prisma-cli
COPY --from=build /usr/src/app/.next/standalone ./
COPY --from=build /usr/src/app/.next/static ./.next/static
COPY public ./public
COPY prisma ./prisma
COPY startup.sh ./

CMD ["sh", "/usr/src/app/startup.sh"]

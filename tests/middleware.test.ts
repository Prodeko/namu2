import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { before, mock, test } from "node:test";

const BASE = "http://localhost:3000";
const secret = "local-test-secret-local-test-secret-0000";
process.env.AUTH_SECRET = secret;
process.env.SKIP_ENV_VALIDATION = "1";
process.env.NEXT_PUBLIC_URL_DEV = BASE;
mock.method(console, "info", () => {});

let run: (path: string, headers?: HeadersInit) => Promise<string>;
let matchers: unknown[];

before(async () => {
  const { middleware, config } = await import("../src/middleware");
  matchers = config.matcher;
  /** Where the middleware sends a request: a redirect path or "next". */
  run = async (path, headers) => {
    const response = await middleware(
      new NextRequest(BASE + path, { headers }),
    );
    const location = response.headers.get("location");
    return location ? new URL(location).pathname : "next";
  };
});

const cookie = async (role: "USER" | "ADMIN" | "SUPERADMIN") => ({
  cookie: `next-auth.session-token=${await encode({
    token: { userId: 1, role },
    secret,
  })}`,
});

test("matching does not depend on request headers", () => {
  for (const matcher of matchers) assert.equal(typeof matcher, "string");
});

test("signed-out callers are sent to login", async () => {
  for (const path of ["/admin/users", "/admin/users?loggedOut=1", "/shop"]) {
    assert.equal(await run(path), "/login", path);
  }
  assert.equal(await run("/login"), "next");
  assert.equal(await run("/login?loggedOut=true"), "next");
});

test("unreadable tokens count as signed out", async () => {
  const unreadable: Record<string, string>[] = [
    { authorization: "Bearer %" },
    { authorization: "Bearer a.b.c" },
    { authorization: "Bearer" },
    { cookie: "next-auth.session-token=garbage" },
    { cookie: "next-auth.session-token=%" },
  ];
  for (const headers of unreadable) {
    assert.equal(await run("/admin/users", headers), "/login");
    assert.equal(await run("/login", headers), "next");
  }
});

test("roles reach only their own pages", async () => {
  const user = await cookie("USER");
  assert.equal(await run("/shop", user), "next");
  assert.equal(await run("/admin/users", user), "/shop");

  const admin = await cookie("ADMIN");
  assert.equal(await run("/admin/users", admin), "next");
  assert.equal(await run("/admin/superadmin", admin), "/admin/edit-products");
  assert.equal(
    await run("/admin/superadmin", await cookie("SUPERADMIN")),
    "next",
  );
});

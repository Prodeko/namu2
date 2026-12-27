/**
 * Every exported server action and API route is listed here with the role it
 * requires. Callers below that role must be rejected before anything is read
 * from or written to the database or blob storage. Actions that are missing
 * from the list fail the last test.
 *
 * Run with `pnpm test`. The session, database and storage are mocked.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { beforeEach, mock, test } from "node:test";

import { Prisma } from "@prisma/client";

type Role = "USER" | "ADMIN" | "SUPERADMIN";
// biome-ignore lint/suspicious/noExplicitAny: actions have unrelated signatures
type AnyFn = (...args: any[]) => unknown;

let role: Role | undefined;
let sideEffects: string[] = [];
/** Query results that replace the permissive defaults, e.g. "product.findMany". */
let results: Record<string, unknown> = {};
/** Arguments of each recorded call, in order. */
let calls: [string, unknown][] = [];

const session = () => role && { user: { userId: 7, role } };

/** Stand-in for Prisma: records each call and returns a permissive result. */
const createDb = (): unknown =>
  new Proxy(
    {},
    {
      get: (_, model) => {
        const name = String(model);
        if (name === "$transaction") {
          return (run: (tx: unknown) => unknown) => run(createDb());
        }
        if (name.startsWith("$")) {
          return async () => {
            sideEffects.push(name);
            return [];
          };
        }
        return new Proxy(
          {},
          {
            get: (_, method) => async (args: unknown) => {
              const call = `${name}.${String(method)}`;
              sideEffects.push(call);
              calls.push([call, args]);
              if (call in results) return results[call];
              if (/findMany|groupBy/.test(String(method))) return [];
              if (method === "count") return 0;
              if (method === "aggregate")
                return { _sum: {}, _count: {}, _avg: {} };
              return { id: 1, WishLike: [], newAccountId: null, balance: null };
            },
          },
        );
      },
    },
  );

const src = (path: string) => new URL(`../src/${path}`, import.meta.url).href;

mock.module(src("auth/session.ts"), {
  namedExports: { getAppSession: async () => session() },
});
mock.module(src("server/db/prisma.ts"), { namedExports: { db: createDb() } });
mock.module(src("env/server.mjs"), {
  namedExports: {
    serverEnv: {
      SERVER_AZURE_BLOB_CONNECTION_STRING: "test",
      AZURE_BLOB_CONTAINER_NAME: "staging",
      STRIPE_TESTMODE_SECRET_KEY: "sk_test_dummy",
    },
  },
});
const uploads: File[] = [];
mock.module(src("common/azureBlobService.ts"), {
  defaultExport: class {
    async uploadFileToBlob(file: File) {
      sideEffects.push("blob.upload");
      uploads.push(file);
    }
  },
});
mock.module("next/cache", { namedExports: { revalidatePath: () => {} } });
mock.module("next/navigation", {
  namedExports: { redirect: () => {}, RedirectType: { push: "push" } },
});
mock.method(console, "error", () => {});

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const form = (values: Record<string, string | File>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const imageForm = (bytes: number[], type = "image/png") =>
  form({ file: new File([new Uint8Array(bytes)], "x", { type }) });
const productForm = () =>
  form({
    name: "Tea",
    description: "Hot",
    price: "1",
    category: "FOOD",
    stock: "1",
    imageFilePath: "https://example.com/a.png",
  });
const range = [new Date(0), new Date(1)];

/** Required role per action, with arguments that would otherwise succeed. */
const guarded: Record<string, Record<string, [Role, () => unknown[]]>> = {
  "admin/changeRole.ts": { changeUserRole: ["SUPERADMIN", () => [2, "ADMIN"]] },
  "admin/createProduct.ts": {
    createProductAction: ["ADMIN", () => [{ message: "" }, productForm()]],
  },
  "admin/deactivateProduct.ts": { deactivateProduct: ["ADMIN", () => [1]] },
  "admin/deleteWish.ts": { deleteWish: ["ADMIN", () => [1]] },
  "admin/editWish.ts": { editWishAction: ["ADMIN", () => [1, "ACCEPTED"]] },
  "admin/getUserBalance.ts": { getUserBalanceAction: ["ADMIN", () => [2]] },
  "admin/uploadProductImage.ts": {
    uploadProductImageAction: ["ADMIN", () => [imageForm(PNG)]],
  },
  "announcements/getAnnouncementStats.ts": {
    getAnnouncementStats: ["SUPERADMIN", () => []],
  },
  "announcements/setAnnouncementActive.ts": {
    setAnnouncementActive: ["SUPERADMIN", () => ["x", true]],
  },
  "stats/balances.ts": { getActiveBalanceSum: ["ADMIN", () => []] },
  "stats/deposits.ts": {
    getDepositData: ["ADMIN", () => range],
    getDepositMethodStats: ["ADMIN", () => range],
    getDepositStatsByDay: ["ADMIN", () => range],
    getDepositStatsByHour: ["ADMIN", () => range],
    getDepositStatsByMonth: ["ADMIN", () => range],
    getDepositStatsByWeek: ["ADMIN", () => range],
  },
  "stats/transactions.ts": {
    getSalesDataGroupedByProduct: ["ADMIN", () => range],
    getSalesStats: ["ADMIN", () => range],
    getSalesTimeseries: ["ADMIN", () => [...range, "day"]],
  },
  "stats/users.ts": {
    getLegacyUserCount: ["ADMIN", () => []],
    getLoginDataByDeviceType: ["ADMIN", () => range],
    getLoginDataByLoginMethod: ["ADMIN", () => range],
    getMigratedUserCount: ["ADMIN", () => []],
    getUserCount: ["ADMIN", () => []],
  },
  "stats/wish.ts": {
    getWishCount: ["ADMIN", () => []],
    getWishCountByStatus: ["ADMIN", () => []],
  },
  "transaction/addFunds.tsx": {
    addMobilePayFundsAction: ["USER", () => [5]],
    adminAddFundsAction: ["ADMIN", () => [5, 2]],
  },
  "transaction/purchase.tsx": {
    purchaseAction: ["USER", () => [[{ id: 1, price: 2.5, quantity: 1 }]]],
  },
  "account/migration.ts": {
    migrateAccountAction: ["USER", () => [{}, form({ legacyAccountId: "1" })]],
  },
  "account/setupNfcLogin.ts": { setNfcLogin: ["USER", () => ["tag"]] },
  "announcements/recordAnnouncementOutcome.ts": {
    recordAnnouncementOutcome: ["USER", () => ["x", "snooze"]],
  },
  "wish/createWish.ts": { createWishAction: ["USER", () => ["Tea", "Hot"]] },
  "wish/toggleWishLike.ts": { toggleWishLikeAction: ["USER", () => [1]] },
};

/** Safe without a role: public by design, or only touch the caller's own data. */
const unguarded: Record<string, string[]> = {
  "account/changePincode.ts": ["changePincodeAction"], // own session + old PIN
  "account/create.ts": ["createAccountAction"], // sign-up
  "account/getBalance.ts": ["getCurrentUserBalance"], // own, 0 if signed out
  "account/getFavoriteProducts.ts": ["getFavoriteProducts"], // own, or []
  "account/getProfile.ts": ["getOwnMigrationStatus", "getOwnProfile"], // own
  "account/migration.ts": ["getUnmigratedAccounts"], // sign-up form
  "announcements/getActiveAnnouncementStates.ts": [
    "getActiveAnnouncementStates", // own, empty if signed out
  ],
  "auth/linkKeycloak.ts": [
    "beginKeycloakLink", // own session
    "getKeycloakLinkStatus", // own session
    "handleKeycloakCallback", // Keycloak session
  ],
  "auth/logout.ts": ["logoutAction"],
  "transaction/stripeDeposit.ts": [
    "confirmStripeDepositAction", // own session, covered below
    "createStripeDepositAction", // own session, covered below
  ],
};

const callers: [string, Role | undefined, number][] = [
  ["signed-out", undefined, -1],
  ["USER", "USER", 0],
  ["ADMIN", "ADMIN", 1],
  ["SUPERADMIN", "SUPERADMIN", 2],
];
const rank = { USER: 0, ADMIN: 1, SUPERADMIN: 2 };

const load = async (file: string, name: string) =>
  (await import(src(`server/actions/${file}`)))[name] as AnyFn;

beforeEach(() => {
  role = undefined;
  sideEffects = [];
  results = {};
  calls = [];
  uploads.length = 0;
});

for (const [file, actions] of Object.entries(guarded)) {
  for (const [name, [required, args]] of Object.entries(actions)) {
    for (const [caller, callerRole, callerRank] of callers) {
      const allowed = callerRank >= rank[required];
      test(`${name}: ${allowed ? "allows" : "rejects"} ${caller}`, async () => {
        const action = await load(file, name);
        role = callerRole;
        let refused = false;
        try {
          const result = (await action(...args())) as Record<string, unknown>;
          refused = Boolean(result?.error || result?.message);
        } catch {
          refused = true;
        }
        if (allowed) {
          assert.notEqual(sideEffects.length, 0, "never reached its work");
        } else {
          assert.ok(refused, "did not report a refusal");
          assert.deepEqual(sideEffects, []);
        }
      });
    }
  }
}

test("card top-up actions reject signed-out callers", async () => {
  const file = "transaction/stripeDeposit.ts";
  const create = await load(file, "createStripeDepositAction");
  const confirm = await load(file, "confirmStripeDepositAction");
  assert.deepEqual(await create(5), { error: "Session is invalid" });
  assert.deepEqual(await confirm("pi_1"), { error: "Session is invalid" });
});

test("purchases use the stored price and valid quantities", async () => {
  const purchase = await load("transaction/purchase.tsx", "purchaseAction");
  role = "USER";
  const stored = () => ({
    "product.findMany": [
      { id: 1, name: "Tea", Prices: [{ price: new Prisma.Decimal("1.1") }] },
      { id: 2, name: "Bun", Prices: [{ price: new Prisma.Decimal("2.2") }] },
    ],
    "userBalance.findFirst": {
      balance: new Prisma.Decimal(10),
      validStart: new Date(0),
    },
    "productInventory.findFirst": {
      productId: 1,
      quantity: 5,
      validStart: new Date(0),
    },
  });
  const tea = { id: 1, price: 1.1, quantity: 3 };

  const malformed = [
    undefined,
    [],
    [{ ...tea, quantity: -5 }],
    [{ ...tea, quantity: 0 }],
    [{ ...tea, quantity: 0.5 }],
    [{ ...tea, quantity: "1" }],
    [tea, tea],
  ];
  for (const cart of malformed) {
    results = stored();
    const result = (await purchase(cart)) as { error?: string };
    assert.equal(result.error, "Invalid shopping cart");
  }
  assert.deepEqual(sideEffects, []);

  const refused = [
    [{ ...tea, price: 0.01 }],
    [{ ...tea, price: -1 }],
    [{ id: 3, price: 1, quantity: 1 }], // deleted, hidden or unknown
    [tea, { id: 2, price: 2.2, quantity: 4 }], // costs more than the balance
  ];
  for (const cart of refused) {
    results = stored();
    assert.ok(((await purchase(cart)) as { error?: string }).error);
  }
  assert.ok(sideEffects.every((call) => /\.find(Many|First)$/.test(call)));

  calls = [];
  results = stored();
  const cart = [tea, { id: 2, price: 2.2, quantity: 1 }];
  assert.deepEqual(await purchase(cart), { transactionId: "1" });
  const args = (name: string) =>
    JSON.parse(JSON.stringify(calls.find(([call]) => call === name)?.[1]));
  const { where } = args("product.findMany");
  assert.deepEqual([where.isActive, where.isDisabled], [true, false]);
  assert.equal(args("userBalance.create").data.balance, "4.5");
  assert.equal(args("transaction.create").data.totalPrice, "5.5");
  assert.deepEqual(
    args("transactionItem.createMany").data.map(
      (item: Record<string, unknown>) => [
        item.singleItemPrice,
        item.totalPrice,
      ],
    ),
    [
      ["1.1", "3.3"],
      ["2.2", "2.2"],
    ],
  );
});

test("wish decision route is admin only", async () => {
  const { POST } = await import(src("app/api/wish/decision/route.ts"));
  const send = () =>
    POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ wishId: 1, decision: "ACCEPTED" }),
      }),
    );
  assert.equal((await send()).status, 401);
  role = "USER";
  assert.equal((await send()).status, 403);
  assert.deepEqual(sideEffects, []);
  role = "ADMIN";
  assert.equal((await send()).status, 200);
  assert.deepEqual(sideEffects, ["wish.update"]);
});

test("image upload checks content and size, not the client's type", async () => {
  const upload = await load(
    "admin/uploadProductImage.ts",
    "uploadProductImageAction",
  );
  role = "ADMIN";
  const svg = [...new TextEncoder().encode("<svg onload='x'/>")];
  const rejected = [
    new FormData(),
    form({ file: "text" }),
    imageForm([]),
    imageForm(svg, "image/svg+xml"),
    imageForm(svg, "image/png"),
    imageForm([...PNG, ...new Array(1024 * 1024).fill(0)]),
  ];
  for (const data of rejected) {
    assert.ok(((await upload(data)) as { error?: string }).error);
  }
  assert.deepEqual(sideEffects, []);

  const result = (await upload(imageForm(PNG, "text/html"))) as {
    blobName: string;
  };
  assert.match(result.blobName, /^product-[0-9a-f-]+\.png$/);
  assert.equal(uploads[0]?.type, "image/png");
});

test("every server action is listed above", () => {
  const root = new URL("../src/", import.meta.url);
  const isActionFile = (path: string) =>
    /\.tsx?$/.test(path) &&
    /^\s*["']use server["']/.test(readFileSync(new URL(path, root), "utf8"));
  const files = (readdirSync(root, { recursive: true }) as string[])
    .map((path) => path.replaceAll("\\", "/"))
    .filter(isActionFile);

  for (const path of files) {
    if (path === "auth/session.ts") continue; // returns the caller's session
    assert.match(
      path,
      /^server\/actions\//,
      `unexpected "use server": ${path}`,
    );
    const file = path.replace("server/actions/", "");
    const exported = [
      ...readFileSync(new URL(path, root), "utf8").matchAll(
        /^export (?:const|async function) (\w+)/gm,
      ),
    ].map((match) => match[1]);
    const listed = [
      ...Object.keys(guarded[file] ?? {}),
      ...(unguarded[file] ?? []),
    ];
    assert.deepEqual(exported.sort(), listed.sort(), path);
  }
});

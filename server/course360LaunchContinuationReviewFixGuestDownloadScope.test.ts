import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName } from "drizzle-orm";
import { AsyncLocalStorage } from "node:async_hooks";
import * as schema from "../drizzle/schema";
import { guestTestDb } from "./lib/course360LaunchContinuationGuestTestDb";
import { createCourse360GuestCheckout } from "./lib/course360LaunchContinuationGuestCheckout";
import { acceptCourse360GuestPurchase, runCourse360GuestJob } from "./lib/course360LaunchContinuationGuest";
import { deliverCourse360GuestDownload, listCourse360GuestDownloads } from "./lib/course360LaunchContinuationGuestDownload";
import { course360ContinuationGuestFileDelivery } from "./lib/course360LaunchContinuationDownloadRoute";
import { course360GuestPurchases as purchases, course360GuestDownloadCounters as counters } from "./lib/course360LaunchContinuationGuestTables";
import { course360EntitlementSources as sources } from "./lib/course360HostedCheckoutTables";

const mock = vi.hoisted(() => ({ getDb: vi.fn(), storage: vi.fn(), limit: vi.fn() }));
vi.mock("./db", () => ({ getDb: mock.getDb, getOrgIdForUserWithFallback: vi.fn(), requireOrgAdmin: vi.fn() }));
vi.mock("./storage", () => ({ storageGet: mock.storage }));
vi.mock("./_core/email", () => ({ sendEmailViaOrg: vi.fn(async () => { throw new Error("No real email permitted in review fix tests"); }) }));
vi.mock("./lib/course360LaunchAuthSecurity", () => ({ enforceCourse360AuthLimit: mock.limit }));

const req = { hostname: "academy.course360.app", headers: { origin: "https://academy.course360.app", "content-type": "application/json" } };
const school = { id: 7, name: "Academy", slug: "academy", isActive: true };
const product = { id: 61, orgId: 7, slug: "original-download", title: "Original download", visibility: "published", enrollmentClosed: false, defaultAccessDays: 3, defaultMaxDownloads: 2 };
const file = { id: 91, productId: 61, fileName: "original.pdf", fileKey: "original/file", fileUrl: "synthetic-stored-reference" };
let db: ReturnType<typeof guestTestDb>, purchaseId: string;
type Read = { table: string; locking: boolean; inside: boolean };
let reads: Read[], writes: Array<{ operation: string; table: string }>, beforeRead: ((read: Read) => void) | undefined;
const transactionContext = new AsyncLocalStorage<boolean>();

/** Instrument actual predicate-evaluating selects, never supply authoritative rows
 * or bypass a guard. The interleaving hook runs before the adapter's current read. */
function observeCurrentReads() {
  const transaction = db.transaction.bind(db);
  db.transaction = (work: (tx: any) => Promise<unknown>) => transaction((tx: any) => transactionContext.run(true, () => work(tx)));
  const select = db.select.bind(db);
  db.select = (...args: any[]) => {
    const query = select(...args);
    let table: any, locking = false;
    const proxy = new Proxy(query, {
      get(target, key) {
        if (key === "then") return (resolve: any, reject: any) => Promise.resolve().then(() => {
          const read = { table: getTableName(table), locking, inside: db.insideTransaction };
          reads.push(read); beforeRead?.(read);
          return target;
        }).then(resolve, reject);
        const value = target[key];
        if (typeof value !== "function") return value;
        return (...values: any[]) => {
          if (key === "from") table = values[0];
          if (key === "for") { expect(values[0]).toBe("update"); locking = true; }
          value.apply(target, values); return proxy;
        };
      },
    });
    return proxy;
  };
  db.fail((operation: string, table: string) => { if (operation !== "select") writes.push({ operation, table }); });
}

beforeEach(async () => {
  vi.clearAllMocks(); db = guestTestDb(); reads = []; writes = []; beforeRead = undefined;
  db.seed(schema.organizations, [school, { ...school, id: 8, slug: "foreign" }]);
  db.seed(schema.digitalProducts, [product]);
  db.seed(schema.digitalProductPrices, [{ id: 81, productId: 61, label: "Synthetic free fixture", type: "one_time", amount: "0.00", currency: "USD", isActive: true }]);
  db.seed(schema.users, [{ id: 101, openId: "synthetic-recipient", email: "recipient@example.test", emailVerified: true, name: "Unchanged", role: "member", passwordHash: "unchanged-hash" }]);
  mock.getDb.mockResolvedValue(db); mock.limit.mockResolvedValue(undefined);
  const created = await createCourse360GuestCheckout(db, req, { contentType: "download", slug: product.slug, name: "Recipient", email: "recipient@example.test", termsAccepted: true });
  purchaseId = created.purchaseId;
  let raw = "";
  const transport = vi.fn(async (input: any) => {
    expect(db.insideTransaction).toBe(false);
    const url = /href="([^"]+)"/.exec(input.htmlBody)?.[1];
    raw = new URLSearchParams(new URL(url!).hash.slice(1)).get("token")!; return true;
  });
  expect(await runCourse360GuestJob(db, `${purchaseId}:proof`, transport)).toMatchObject({ completed: true });
  await acceptCourse360GuestPurchase(db, req, { token: raw, actorId: 101, acceptPurchase: true });
  expect(await runCourse360GuestJob(db, `${purchaseId}:grant`)).toMatchObject({ completed: true });
  expect(db.rows(purchases)[0]).toMatchObject({ state: "fulfilled", acceptedUserId: 101, orgId: 7 });
  expect(db.rows(sources)[0]).toMatchObject({ purchaseId: `guest:${purchaseId}`, resourceId: 61, orgId: 7, status: "active" });
  db.seed(schema.digitalProductFiles, [file]);
  mock.storage.mockImplementation(async (key: string) => {
    // Another concurrent request may have entered its own transaction; this
    // invocation must have left its transaction before issuing a capability.
    expect(key).toBe(file.fileKey); expect(transactionContext.getStore()).not.toBe(true);
    expect(db.rows(counters)[0].count).toBeGreaterThan(0);
    return { url: "https://storage.example.test/expiring-synthetic" };
  });
  observeCurrentReads();
});

const deliver = (request = req) => deliverCourse360GuestDownload(db, request, 101, purchaseId, 91);
async function denied(work: () => Promise<unknown>, error?: string) {
  const before = structuredClone(db.rows(counters));
  await expect(work()).rejects.toThrow(error);
  expect(db.rows(counters)).toEqual(before);
  expect(writes.filter(write => write.table === getTableName(counters))).toEqual([]);
  expect(mock.storage).not.toHaveBeenCalled();
}
const list = () => listCourse360GuestDownloads(db, req, 101, purchaseId);

describe("B3 current-school guest download authority", () => {
  it("delivers a valid exact-school product only after locked product/file/source and committed count", async () => {
    expect(await deliver()).toEqual({ url: "https://storage.example.test/expiring-synthetic" });
    expect(db.rows(counters)).toMatchObject([{ id: `${purchaseId}:61`, purchaseId, productId: 61, count: 1 }]);
    const productRead = reads.findIndex(read => read.table === getTableName(schema.digitalProducts) && read.locking);
    const fileRead = reads.findIndex(read => read.table === getTableName(schema.digitalProductFiles) && read.locking);
    const sourceRead = reads.findIndex(read => read.table === getTableName(sources) && read.locking);
    expect(productRead).toBeGreaterThanOrEqual(0); expect(fileRead).toBeGreaterThan(productRead); expect(sourceRead).toBeGreaterThan(productRead);
    expect(reads[productRead].inside).toBe(true); expect(reads[fileRead].inside).toBe(true); expect(reads[sourceRead].inside).toBe(true);
    expect(mock.storage).toHaveBeenCalledTimes(1); expect(mock.storage).toHaveBeenCalledWith(file.fileKey);
  });

  it.each([8, 99])("denies accepted source/file after current product moves to foreign school %s without count or storage", async orgId => {
    db.rows(schema.digitalProducts)[0].orgId = orgId;
    await denied(deliver, "current school");
    expect(db.rows(purchases)[0].orgId).toBe(7); expect(db.rows(sources)[0].orgId).toBe(7);
  });
  it("cannot adopt a moved product by using its new school host", async () => {
    db.rows(schema.digitalProducts)[0].orgId = 8;
    await denied(() => deliver({ ...req, hostname: "foreign.course360.app" }));
  });
  it("removed product with surviving accepted source and file is denied", async () => { db.seed(schema.digitalProducts, []); await denied(deliver, "current school"); });
  it.each(["draft", "hidden", "private", "archived"])("current %s product is not deliverable", async visibility => { db.rows(schema.digitalProducts)[0].visibility = visibility; await denied(deliver, "current school"); });
  it("current enrollment-closed product is not deliverable", async () => { db.rows(schema.digitalProducts)[0].enrollmentClosed = true; await denied(deliver, "current school"); });
  it("old legacy publication boolean cannot override current archived state", async () => { Object.assign(db.rows(schema.digitalProducts)[0], { visibility: "archived", isPublished: true }); await denied(deliver, "current school"); });
  it("changed product-school race is observed by locking current read before any counter write", async () => {
    let raced = false;
    beforeRead = read => { if (!raced && read.table === getTableName(schema.digitalProducts)) { expect(read.locking).toBe(true); expect(read.inside).toBe(true); db.rows(schema.digitalProducts)[0].orgId = 8; raced = true; } };
    await denied(deliver, "current school"); expect(raced).toBe(true);
  });
  it("product deactivation race is reread under lock", async () => {
    beforeRead = read => { if (read.table === getTableName(schema.digitalProducts)) { expect(read.locking).toBe(true); db.rows(schema.digitalProducts)[0].visibility = "archived"; } };
    await denied(deliver, "current school");
  });
  it("product removal race is reread under lock", async () => {
    beforeRead = read => { if (read.table === getTableName(schema.digitalProducts)) { expect(read.locking).toBe(true); db.seed(schema.digitalProducts, []); } };
    await denied(deliver, "current school");
  });
  it("denies foreign file parent despite current exact-school product/source", async () => { db.rows(schema.digitalProductFiles)[0].productId = 62; await denied(deliver, "guest download"); });
  it("file reparent after discovery is rejected by locked reread without counter write", async () => {
    let hints = 0;
    beforeRead = read => { if (read.table === getTableName(schema.digitalProductFiles)) { hints++; if (hints === 2) { expect(read.locking).toBe(true); db.rows(schema.digitalProductFiles)[0].productId = 62; } } };
    await denied(deliver, "file parent"); expect(hints).toBe(2);
  });
  it("file removal after discovery is rejected by locked reread", async () => {
    beforeRead = read => { if (read.table === getTableName(schema.digitalProductFiles) && read.locking) db.seed(schema.digitalProductFiles, []); };
    await denied(deliver, "file parent");
  });
  it("missing current storage key denies before count and cannot use stored fileUrl", async () => { db.rows(schema.digitalProductFiles)[0].fileKey = ""; await denied(deliver, "file parent"); });
  it("current inactive school is denied", async () => { db.rows(schema.organizations)[0].isActive = false; await denied(deliver); });
  it("school deactivation during lock acquisition denies", async () => {
    beforeRead = read => { if (read.table === getTableName(schema.organizations) && read.locking) db.rows(schema.organizations)[0].isActive = false; };
    await denied(deliver, "School unavailable");
  });
  it("school routing drift under lock cannot borrow pre-lock host approval", async () => {
    beforeRead = read => { if (read.table === getTableName(schema.organizations) && read.locking) db.rows(schema.organizations)[0].slug = "changed"; };
    await denied(deliver);
  });
  it("membership removal denies without creating a replacement", async () => { db.seed(schema.orgMembers, []); await denied(deliver, "membership"); expect(db.rows(schema.orgMembers)).toEqual([]); });
  it("locked purchase school must remain the exact school whose membership was checked", async () => {
    beforeRead = read => { if (read.table === getTableName(purchases) && read.locking) db.rows(purchases)[0].orgId = 8; };
    await denied(deliver, "fulfilled guest purchase");
  });
  it.each(["suspended", "expired"])("%s exact source cannot borrow an independent manual grant", async status => {
    db.rows(sources)[0].status = status; db.rows(schema.digitalPurchases).push({ id: 2, userId: 101, productId: 61, stripeCheckoutSessionId: "manual-independent" });
    await denied(deliver, "source"); expect(db.rows(schema.digitalPurchases)).toHaveLength(2);
  });
  it("foreign source school cannot authorize old-school purchase", async () => { db.rows(sources)[0].orgId = 8; await denied(deliver, "source"); });
  it("another purchase source cannot authorize this exact purchase", async () => { db.rows(sources)[0].purchaseId = "guest:other"; await denied(deliver, "source"); });
  it("source current expiry denies before count", async () => { db.rows(sources)[0].cutoff = new Date(1); await denied(deliver, "source"); });
  it("source suspension race is checked under lock before count", async () => {
    beforeRead = read => { if (read.table === getTableName(sources)) { expect(read.locking).toBe(true); db.rows(sources)[0].status = "suspended"; } };
    await denied(deliver, "source");
  });
  it("immutable saved cutoff still denies when current product and source duration are extended", async () => {
    const cutoff = new Date(JSON.parse(db.rows(purchases)[0].spec).items[0].cutoff).getTime();
    const savedSpec = db.rows(purchases)[0].spec, savedHash = db.rows(purchases)[0].specHash;
    db.rows(schema.digitalProducts)[0].defaultAccessDays = 99;
    db.rows(sources)[0].cutoff = new Date(cutoff + 86400000);
    const clock = vi.spyOn(Date, "now").mockReturnValue(cutoff);
    try { await denied(deliver, "unexpired"); } finally { clock.mockRestore(); }
    expect(db.rows(purchases)[0].spec).toBe(savedSpec); expect(db.rows(purchases)[0].specHash).toBe(savedHash);
  });
  it("counter mutation failure rolls back new counter and never issues storage", async () => {
    db.fail((operation: string, table: string) => {
      if (operation !== "select") writes.push({ operation, table });
      if (operation === "update" && table === getTableName(counters)) throw new Error("synthetic counter write failure");
    });
    await expect(deliver()).rejects.toThrow("counter write failure");
    expect(db.rows(counters)).toEqual([]); expect(mock.storage).not.toHaveBeenCalled();
    expect(db.rows(purchases)[0].state).toBe("fulfilled"); expect(db.rows(sources)[0].status).toBe("active");
  });
  it("moved product denial does not consume an existing previously used counter", async () => {
    await deliver(); mock.storage.mockClear(); writes = []; db.rows(schema.digitalProducts)[0].orgId = 8;
    await denied(deliver, "current school"); expect(db.rows(counters)[0].count).toBe(1);
  });
  it("saved count remains immutable and third replay is denied without storage", async () => {
    db.rows(schema.digitalProducts)[0].defaultMaxDownloads = 99;
    await deliver(); await deliver(); expect(db.rows(counters)[0].count).toBe(2);
    await expect(deliver()).rejects.toThrow("limit"); expect(db.rows(counters)[0].count).toBe(2); expect(mock.storage).toHaveBeenCalledTimes(2);
  });
  it("concurrent valid replay cannot oversubscribe the last immutable slot", async () => {
    await deliver(); mock.storage.mockClear();
    const results = await Promise.allSettled([deliver(), deliver()]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(db.rows(counters)[0].count).toBe(2); expect(mock.storage).toHaveBeenCalledTimes(1);
  });
  it("uncertain storage failure still conservatively consumes a committed slot", async () => {
    mock.storage.mockImplementationOnce(async () => { expect(db.insideTransaction).toBe(false); expect(db.rows(counters)[0].count).toBe(1); throw new Error("synthetic uncertain storage"); });
    await expect(deliver()).rejects.toThrow("uncertain storage"); expect(db.rows(counters)[0].count).toBe(1);
    await deliver(); await expect(deliver()).rejects.toThrow("limit"); expect(db.rows(counters)[0].count).toBe(2); expect(mock.storage).toHaveBeenCalledTimes(2);
  });
});

describe("B3 listing current authority and unchanged route grant independence", () => {
  it("lists exact current-school file metadata with saved title/limit and no slot/storage", async () => {
    expect(await list()).toEqual([{ productId: 61, title: "Original download", maxDownloads: 2, count: 0, files: [{ id: 91, fileName: "original.pdf" }] }]);
    expect(reads.some(read => read.table === getTableName(schema.digitalProducts) && read.locking && read.inside)).toBe(true);
    expect(db.rows(counters)).toEqual([]); expect(mock.storage).not.toHaveBeenCalled();
  });
  it.each(["moved", "removed", "archived", "closed"])("listing denies %s current product rather than exposing foreign file metadata", async variant => {
    if (variant === "moved") db.rows(schema.digitalProducts)[0].orgId = 8;
    if (variant === "removed") db.seed(schema.digitalProducts, []);
    if (variant === "archived") db.rows(schema.digitalProducts)[0].visibility = "archived";
    if (variant === "closed") db.rows(schema.digitalProducts)[0].enrollmentClosed = true;
    await denied(list, "current school");
  });
  it("listing exact source suspension denies rather than borrowing canonical receipt", async () => { db.rows(sources)[0].status = "suspended"; await denied(list, "source"); });
  it("listing membership removal denies", async () => { db.seed(schema.orgMembers, []); await denied(list, "membership"); });
  it("listing current mailbox verification denies stale accepted purchase", async () => { db.rows(schema.users)[0].emailVerified = false; await denied(list, "recipient"); });
  it("listing current product-school race is checked by the locked read", async () => {
    beforeRead = read => { if (read.table === getTableName(schema.digitalProducts)) { expect(read.locking).toBe(true); db.rows(schema.digitalProducts)[0].orgId = 8; } };
    await denied(list, "current school");
  });
  it("listing cannot include a file now parented to another product", async () => {
    db.rows(schema.digitalProductFiles)[0].productId = 62;
    expect(await list()).toMatchObject([{ files: [] }]); expect(db.rows(counters)).toEqual([]); expect(mock.storage).not.toHaveBeenCalled();
  });
  it("generic guest-only integration reaches real product guard with no count or storage on moved product", async () => {
    db.rows(schema.digitalProducts)[0].orgId = 8;
    await denied(() => course360ContinuationGuestFileDelivery(db, req, { orgId: 7, userId: 101, productId: 61, fileId: 91 }), "current school");
  });
  it("generic guest-only integration retains valid exact-school counted delivery", async () => {
    expect(await course360ContinuationGuestFileDelivery(db, req, { orgId: 7, userId: 101, productId: 61, fileId: 91 })).toEqual({ guestOnly: true, url: "https://storage.example.test/expiring-synthetic" });
    expect(db.rows(counters)[0].count).toBe(1); expect(mock.storage).toHaveBeenCalledTimes(1);
  });
  it("independent canonical/manual generic access remains independent of guest count", async () => {
    db.rows(sources)[0].status = "suspended"; db.rows(schema.digitalPurchases).push({ id: 2, userId: 101, productId: 61, stripeCheckoutSessionId: "manual-independent" });
    expect(await course360ContinuationGuestFileDelivery(db, req, { orgId: 7, userId: 101, productId: 61, fileId: 91 })).toEqual({ guestOnly: false });
    expect(db.rows(counters)).toEqual([]); expect(mock.storage).not.toHaveBeenCalled(); expect(db.rows(schema.digitalPurchases)).toHaveLength(2);
  });
  it("independent managed source generic access remains independent of guest count", async () => {
    db.rows(sources).push({ ...db.rows(sources)[0], id: "independent-source", purchaseId: "original-hosted" });
    expect(await course360ContinuationGuestFileDelivery(db, req, { orgId: 7, userId: 101, productId: 61, fileId: 91 })).toEqual({ guestOnly: false });
    expect(db.rows(counters)).toEqual([]); expect(mock.storage).not.toHaveBeenCalled();
  });
  it("mounted direct guest procedure uses real current-school guard rather than generic route precheck", async () => {
    const { lmsCheckoutLearnerRouter } = await import("./routers/lmsCheckoutRouter");
    const caller = lmsCheckoutLearnerRouter.createCaller({ user: db.rows(schema.users)[0], req, res: { cookie: vi.fn(), setHeader: vi.fn() } } as any);
    db.rows(schema.digitalProducts)[0].orgId = 8;
    await denied(() => caller.course360GuestDownload({ purchaseId, fileId: 91 }), "current school");
  });
});

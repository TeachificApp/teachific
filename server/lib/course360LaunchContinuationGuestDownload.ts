import { and, eq } from "drizzle-orm";
import { organizations, users, orgMembers, digitalProducts, digitalProductFiles } from "../../drizzle/schema";
import { course360GuestPurchases as purchases, course360GuestDownloadCounters as counters } from "./course360LaunchContinuationGuestTables";
import { guestEmail, guestSpec, type GuestItem } from "./course360LaunchContinuationGuestCheckout";
import { assertCourse360LaunchSchoolCommerceHost } from "./course360LaunchSchoolCommerce";
import { course360EntitlementSources as sources } from "./course360HostedCheckoutTables";
import { hostedSourceAccess } from "./course360HostedCheckoutEntitlements";
import { isCourse360MailboxPending } from "./course360LaunchAuth";
import { storageGet } from "../storage";
import { assertPublicQuizDeliveryHost } from "./publicQuizDeliveryScope";

async function lockedGuestDownloadPurchase(tx: any, req: any, userId: number, purchaseId: string) {
  const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update").limit(1);
  const [hint] = await tx.select().from(purchases).where(eq(purchases.id, purchaseId)).limit(1);
  if (!user?.emailVerified || !hint || guestEmail(user.email ?? "") !== hint.recipientEmail || await isCourse360MailboxPending(user.id, tx)) throw new Error("Verified guest recipient required");
  const school = await assertCourse360LaunchSchoolCommerceHost(tx, req, hint.orgId);
  const [lockedSchool] = await tx.select().from(organizations).where(eq(organizations.id, school.id)).for("update").limit(1);
  if (!lockedSchool?.isActive) throw new Error("School unavailable");
  // Recheck routing against the locked school rather than trusting an earlier hint.
  assertPublicQuizDeliveryHost(req, lockedSchool);
  const memberships = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, hint.orgId), eq(orgMembers.userId, userId))).for("update");
  if (memberships.length !== 1) throw new Error("Exact guest school membership required");
  const [p] = await tx.select().from(purchases).where(and(eq(purchases.id, purchaseId), eq(purchases.acceptedUserId, userId))).for("update").limit(1);
  if (!p || p.state !== "fulfilled" || p.orgId !== lockedSchool.id || p.recipientEmail !== guestEmail(user.email ?? "")) throw new Error("Exact fulfilled guest purchase required");
  return p;
}

async function lockGuestDownloadAuthority(tx: any, p: any, userId: number, item: GuestItem) {
  // A paid immutable ID is not current ownership. Org merge moves this row while
  // leaving the historical purchase/source in their original school.
  const [product] = await tx.select().from(digitalProducts).where(eq(digitalProducts.id, item.id)).for("update").limit(1);
  if (!product || product.id !== item.id || product.orgId !== p.orgId || product.visibility !== "published" || product.enrollmentClosed === true) throw new Error("Exact current school guest download unavailable");
  if (item.cutoff && new Date(item.cutoff).getTime() <= Date.now()) throw new Error("Exact unexpired guest download required");
  const boundSources = await tx.select().from(sources).where(and(eq(sources.purchaseId, `guest:${p.id}`), eq(sources.orgId, p.orgId), eq(sources.userId, userId), eq(sources.family, "download"), eq(sources.resourceId, product.id))).for("update");
  if (!boundSources.some((source: any) => hostedSourceAccess(source))) throw new Error("Exact guest purchase source is expired or suspended");
  return product;
}

type GuestDownloadListing = Array<{ productId: number; title: string; maxDownloads: number | null; count: number; files: Array<{ id: number; fileName: string }> }>;
export async function listCourse360GuestDownloads(db: any, req: any, userId: number, purchaseId: string): Promise<GuestDownloadListing> {
  return db.transaction(async (tx: any) => {
    const p = await lockedGuestDownloadPurchase(tx, req, userId, purchaseId);
    const output: GuestDownloadListing = [];
    for (const item of guestSpec(p).items.filter(item => item.family === "download")) {
      const product = await lockGuestDownloadAuthority(tx, p, userId, item);
      const files = await tx.select().from(digitalProductFiles).where(eq(digitalProductFiles.productId, product.id)).for("update");
      const [counter] = await tx.select().from(counters).where(eq(counters.id, `${p.id}:${item.id}`)).limit(1);
      output.push({ productId: item.id, title: item.title, maxDownloads: item.maxDownloads, count: counter?.count ?? 0, files: files.map((file: any) => ({ id: file.id, fileName: file.fileName })) });
    }
    return output;
  });
}
/** Ordinary authenticated recipient + exact current school/product/file/source +
 * immutable configured cutoff and atomic purchase/product counter. Does not
 * issue/persist a bearer proof or adopt a moved product into another school. */
export async function deliverCourse360GuestDownload(db: any, req: any, userId: number, purchaseId: string, fileId: number, resolveStorage: typeof storageGet = storageGet) {
  const fileKey = await db.transaction(async (tx: any) => {
    const p = await lockedGuestDownloadPurchase(tx, req, userId, purchaseId);
    const [hint] = await tx.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, fileId)).limit(1);
    const item = hint && guestSpec(p).items.find(item => item.family === "download" && item.id === hint.productId);
    if (!item) throw new Error("Exact unexpired guest download required");
    const product = await lockGuestDownloadAuthority(tx, p, userId, item);
    // The file hint chooses a product lock, never a capability. Reread its parent
    // and key under lock before consuming a slot so a concurrent reparent fails.
    const [file] = await tx.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, fileId)).for("update").limit(1);
    if (!file?.fileKey || file.productId !== product.id) throw new Error("Exact current guest download file parent required");
    const id = `${p.id}:${item.id}`;
    await tx.insert(counters).values({ id, purchaseId: p.id, productId: item.id, count: 0 }).onDuplicateKeyUpdate({ set: { id } });
    const [counter] = await tx.select().from(counters).where(eq(counters.id, id)).for("update").limit(1);
    if (!counter || counter.purchaseId !== p.id || counter.productId !== product.id || item.maxDownloads !== null && counter.count >= item.maxDownloads) throw new Error("Configured purchase download limit reached");
    await tx.update(counters).set({ count: counter.count + 1 }).where(eq(counters.id, id));
    return file.fileKey as string;
  });
  // Count is committed before issuing the expiring storage capability. A failed
  // or uncertain storage response consumes the slot conservatively; support must
  // review instead of blind decrement/replay. Never persist the presigned URL.
  const result = await resolveStorage(fileKey);
  return { url: result.url };
}

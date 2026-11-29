import { course360ContinuationGuestFileDelivery } from "./lib/course360LaunchContinuationDownloadRoute";
import { Router, Request, Response } from "express";
import { getOrderByToken, getDigitalProduct, incrementDownloadCount, logDownload } from "./lmsDb";
import { storageGet } from "./storage";
import { getDb, requireOrgAdmin } from "./db";
import { course360LaunchSchoolCommerceTokenAccess } from "./lib/course360LaunchSchoolCommerceDownload";
import { createContext } from "./_core/context";
import { requireCourse360LaunchSchoolCommerceLearner } from "./lib/course360LaunchSchoolCommerce";
import { hasCourse360SourceEntitlement } from "./lib/course360HostedCheckoutEntitlements";
import { digitalProductFiles, digitalProducts, users, orgMembers } from "../drizzle/schema";
import { and,eq } from "drizzle-orm";

const router = Router();
router.get("/file/:fileId", async (req: Request, res: Response) => {
  try {
    if (!/^[1-9][0-9]*$/.test(req.params.fileId)) return res.status(400).json({ error: "Invalid file" });
    const connection = await getDb();
    if (!connection) return res.status(503).json({ error: "Download access is temporarily unavailable." });
    const [file] = await connection.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, Number(req.params.fileId))).limit(1);
    if (!file) return res.status(404).json({ error: "File not found." });
    const [product] = await connection.select().from(digitalProducts).where(eq(digitalProducts.id, file.productId)).limit(1);
    if (!product) return res.status(404).json({ error: "Product not found." });
    const ctx = await createContext({ req, res, info: undefined as any });
    await requireCourse360LaunchSchoolCommerceLearner(connection, ctx, product.orgId);
    let allowed = (product as any).isFree === true || await hasCourse360SourceEntitlement(connection, { orgId: product.orgId, userId: ctx.user!.id, family: "download", resourceId: product.id });
    if (!allowed && req.query.preview === "1") {
      await requireOrgAdmin(ctx.user!.id, ctx.user!.role, product.orgId);
      allowed = true;
    }
    if (!allowed) return res.status(403).json({ error: "Current download access is required. Contact the school owner for recovery." });
    // Preview is a CURRENT persisted administrator capability, not a browser
    // flag or stale cookie/global-role count bypass. Legacy independent access stays.
    if(req.query.preview === "1") {
      const [actor]=await connection.select().from(users).where(eq(users.id,ctx.user!.id)).limit(1);
      const members=await connection.select().from(orgMembers).where(and(eq(orgMembers.orgId,product.orgId),eq(orgMembers.userId,ctx.user!.id)));
      if(!actor || members.length!==1 || !(["site_owner","site_admin"].includes(actor.role) || ["org_super_admin","org_admin","sub_admin"].includes(members[0].role)))return res.status(403).json({error:"Current exact-school preview administrator required."});
      await requireOrgAdmin(actor.id, actor.role, product.orgId);
    }
    if(req.query.preview !== "1") {
      const counted = await course360ContinuationGuestFileDelivery(connection, req, {orgId:product.orgId,userId:ctx.user!.id,productId:product.id,fileId:file.id});
      if(counted.guestOnly) {
        if(!counted.url)return res.status(403).json({error:"Exact current guest purchase access is required."});
        res.setHeader("Cache-Control", "private, no-store");return res.redirect(302,counted.url);
      }
    }
    const { url } = await storageGet(file.fileKey);
    res.setHeader("Cache-Control", "private, no-store");
    return res.redirect(302, url);
  } catch (error: any) {
    const status = error?.code === "UNAUTHORIZED" ? 401 : ["FORBIDDEN", "NOT_FOUND"].includes(error?.code) ? 403 : 503;
    return res.status(status).json({ error: "Download access is unavailable. Sign in to the owning school or contact its owner." });
  }
});

/**
 * GET /api/download/:token
 * Validates the download token, checks access controls (expiry, download count),
 * logs the download, and redirects to a presigned S3 URL.
 */
router.get("/:token", async (req: Request, res: Response) => {
  const { token } = req.params;

  try {
    const order = await getOrderByToken(token);

    if (!order) {
      return res.status(404).json({ error: "Download link not found." });
    }

    if (order.status !== "paid") {
      return res.status(403).json({ error: "Payment not confirmed. Please contact support." });
    }

    // Check download count limit
    if (order.maxDownloads !== null && order.maxDownloads !== undefined) {
      const count = order.downloadCount ?? 0;
      if (count >= order.maxDownloads) {
        return res.status(403).json({
          error: `Download limit reached (${order.maxDownloads} downloads allowed).`,
          limitReached: true,
        });
      }
    }

    // Get the product file
    const product = await getDigitalProduct(order.productId);
    if (!product) {
      return res.status(404).json({ error: "Product not found." });
    }
    const connection = await getDb();
    if (!connection) return res.status(503).json({ error: "Download access is temporarily unavailable. Please retry or contact the school owner." });
    if (!await course360LaunchSchoolCommerceTokenAccess(connection, req, order, product)) {
      const expired = !!order.accessExpiresAt && new Date(order.accessExpiresAt).getTime() <= Date.now();
      return res.status(403).json({ error: expired ? "This download link has expired." : "Current download access is required. Contact the school owner for purchase recovery.", ...(expired ? { expired: true } : {}) });
    }

    // Generate a presigned S3 URL (1 hour expiry)
    const { url: presignedUrl } = await storageGet(product.fileKey);

    // Log the download and increment count
    await Promise.all([
      incrementDownloadCount(order.id),
      logDownload({
        orderId: order.id,
        productId: product.id,
        ipAddress: (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ?? req.socket.remoteAddress,
        userAgent: req.headers["user-agent"],
      }),
    ]);

    // Redirect to the presigned URL
    return res.redirect(302, presignedUrl);
  } catch (err: any) {
    if (err?.code === "NOT_FOUND" || err?.code === "FORBIDDEN") return res.status(403).json({ error: "Download is not available in this school." });
    console.error("[DigitalDownload] Access or storage unavailable");
    return res.status(500).json({ error: "Internal server error." });
  }
});

export default router;

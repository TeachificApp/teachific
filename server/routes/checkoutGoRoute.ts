/**
 * GET /api/checkout/go/:type/:id
 *
 * Sends a buyer from a page button to the school's checkout for one item.
 * Page builders store products by picker type + numeric id; the hosted
 * checkout page is addressed by content type + slug. Free items land on the
 * same page, which shows "Get Free Access" instead of a payment step.
 */
import type { Express, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import {
  lmsCourses, digitalProducts, physicalProducts, webinars, workshops, membershipPlans, bundles,
} from "../../drizzle/schema";

/** Picker type (page builders) → hosted checkout content type. */
export const CHECKOUT_GO_TYPES: Record<string, string> = {
  course: "course",
  cohort: "course",
  quiz: "course",
  download: "download",
  physical: "physical_product",
  physical_product: "physical_product",
  webinar: "webinar",
  workshop: "workshop",
  membership_plan: "membership_plan",
  course_bundle: "bundle",
};

export async function resolveCheckoutGoPath(type: string, id: number): Promise<string | null> {
  const contentType = CHECKOUT_GO_TYPES[type];
  if (!contentType || !Number.isSafeInteger(id) || id <= 0) return null;
  const db = await getDb();
  if (!db) return null;
  let slug: string | null = null;
  switch (contentType) {
    case "course": {
      const [row] = await db.select({ slug: lmsCourses.slug }).from(lmsCourses).where(eq(lmsCourses.id, id)).limit(1);
      slug = row?.slug ?? null; break;
    }
    case "download": {
      const [row] = await db.select({ slug: digitalProducts.slug }).from(digitalProducts).where(eq(digitalProducts.id, id)).limit(1);
      slug = row?.slug ?? null; break;
    }
    case "physical_product": {
      const [row] = await db.select({ slug: physicalProducts.slug }).from(physicalProducts).where(eq(physicalProducts.id, id)).limit(1);
      slug = row?.slug ?? null; break;
    }
    case "webinar": {
      const [row] = await db.select({ slug: webinars.slug }).from(webinars).where(eq(webinars.id, id)).limit(1);
      slug = row?.slug ?? null; break;
    }
    case "workshop": {
      const [row] = await db.select({ slug: workshops.slug }).from(workshops).where(eq(workshops.id, id)).limit(1);
      slug = row?.slug ?? null; break;
    }
    case "membership_plan": {
      const [row] = await db.select({ id: membershipPlans.id }).from(membershipPlans).where(eq(membershipPlans.id, id)).limit(1);
      slug = row ? String(row.id) : null; break;
    }
    case "bundle": {
      const [row] = await db.select({ id: bundles.id }).from(bundles).where(eq(bundles.id, id)).limit(1);
      slug = row ? String(row.id) : null; break;
    }
  }
  if (!slug) return null;
  return `/checkout/${contentType}/${encodeURIComponent(slug)}`;
}

export function registerCheckoutGoRoute(app: Express) {
  app.get("/api/checkout/go/:type/:id", async (req: Request, res: Response) => {
    try {
      const path = await resolveCheckoutGoPath(String(req.params.type), Number(req.params.id));
      res.setHeader("Cache-Control", "no-store");
      if (!path) {
        res.status(404).type("text/plain").send("This item isn't available for checkout.");
        return;
      }
      const option = Number(req.query.option);
      res.redirect(302, Number.isSafeInteger(option) && option > 0 ? `${path}?option=${option}` : path);
    } catch (error) {
      console.error("[checkoutGo] failed", error);
      res.status(500).type("text/plain").send("Checkout is temporarily unavailable.");
    }
  });
}

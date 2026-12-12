/**
 * Default team pricing for a course: volume-discount tiers ("5+ seats, 15% off").
 *
 * Each tier is stored as a team-priced row in lms_pricing_options
 * (isTeamPricing = true, minSeats, perSeatPrice), which the hosted checkout
 * already understands: it shows a seat stepper and charges per seat.
 * The discount is not stored on its own; it is the per-seat price relative to
 * the course's main price, and per-seat prices are rescaled when that price changes.
 */
import { and, asc, eq } from "drizzle-orm";
import { lmsPricingOptions } from "../../drizzle/schema";

export const TEAM_TIER_MAX_SEATS = 500;

export function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

export function teamPerSeatPrice(primaryPrice: number, discountPercent: number) {
  return roundMoney(Math.max(0, primaryPrice) * (1 - Math.min(100, Math.max(0, discountPercent)) / 100));
}

export function teamDiscountPercent(primaryPrice: number, perSeatPrice: number) {
  if (!(primaryPrice > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - perSeatPrice / primaryPrice) * 1000) / 10));
}

/** Team tiers bill the way the course bills: once, or per seat each period. */
export function teamTierBilling(course: { pricingType?: string | null; subscriptionInterval?: string | null }) {
  const recurring = course.pricingType === "subscription" || course.pricingType === "trial_then_subscription";
  return {
    pricingType: (recurring ? "subscription" : "one_time") as "subscription" | "one_time",
    subscriptionInterval: recurring ? ((course.subscriptionInterval as "monthly" | "quarterly" | "annual" | null) ?? "monthly") : null,
  };
}

export function teamTierLabel(minSeats: number) {
  return `Team — ${minSeats}+ seats`;
}

export async function listCourseTeamTiers(db: any, course: { id: number; price: unknown }) {
  const primaryPrice = Number(course.price ?? 0);
  const rows = await db.select().from(lmsPricingOptions)
    .where(and(eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isTeamPricing, true)))
    .orderBy(asc(lmsPricingOptions.minSeats));
  return rows.map((row: any) => {
    const perSeatPrice = Number(row.perSeatPrice ?? row.price ?? 0);
    return {
      id: row.id as number,
      minSeats: Number(row.minSeats ?? 2),
      perSeatPrice,
      discountPercent: teamDiscountPercent(primaryPrice, perSeatPrice),
      isActive: Boolean(row.isActive),
      primaryPrice,
    };
  });
}

/**
 * Keep each tier's discount and billing in step with the course after its
 * price or billing changes. Call with the course's price from before the save.
 */
export async function syncCourseTeamTiers(
  db: any,
  course: { id: number; price: unknown; pricingType?: string | null; subscriptionInterval?: string | null },
  oldPrice: number,
) {
  const newPrice = Number(course.price ?? 0);
  const rows = await db.select().from(lmsPricingOptions)
    .where(and(eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isTeamPricing, true)));
  if (!rows.length) return;
  const billing = teamTierBilling(course);
  for (const row of rows) {
    const currentPerSeat = Number(row.perSeatPrice ?? row.price ?? 0);
    const perSeat = oldPrice > 0 && oldPrice !== newPrice
      ? teamPerSeatPrice(newPrice, teamDiscountPercent(oldPrice, currentPerSeat))
      : currentPerSeat;
    const changed = perSeat !== currentPerSeat || row.pricingType !== billing.pricingType || (row.subscriptionInterval ?? null) !== billing.subscriptionInterval;
    if (!changed) continue;
    await db.update(lmsPricingOptions)
      .set({ perSeatPrice: perSeat.toFixed(2), price: perSeat.toFixed(2), ...billing, teamStripePriceId: null })
      .where(eq(lmsPricingOptions.id, row.id));
  }
}

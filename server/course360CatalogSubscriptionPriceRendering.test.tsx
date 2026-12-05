import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { CatalogComparisonCards } from "../client/src/components/CatalogComparisonCards";
import { createCatalogComparisonData } from "../shared/catalogComparisonModule";
import { course360CatalogTestDb } from "./lib/course360CatalogTestDb";
import { listCourse360CatalogItems } from "./lib/course360CatalogSources";
import * as schema from "../drizzle/schema";
const denied = vi.fn(() => { throw new Error("Live side effects forbidden"); });
beforeEach(() => { denied.mockClear(); vi.stubGlobal("fetch", denied); vi.stubGlobal("XMLHttpRequest", denied); vi.stubGlobal("WebSocket", denied); });
afterEach(() => { cleanup(); expect(denied).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });
async function sources(primaryPatch: Record<string, unknown> = {}, withOptions = false) {
  const db = course360CatalogTestDb();
  const common = { orgId: 42, status: "public", isFree: false, description: "Saved description", pricingType: "subscription", type: "course" };
  db.seed(schema.lmsCourses, [{ ...common, id: 1, title: "Monthly course", slug: "monthly-course", price: "49.99", currency: "usd", subscriptionInterval: "monthly", ...primaryPatch }, { ...common, id: 2, title: "Annual course", slug: "annual-course", price: "499.99", currency: "eur", subscriptionInterval: "annual" }]);
  db.seed(schema.lmsPricingOptions, withOptions ? [
    { id: 10, courseId: 1, isActive: true, pricingType: "subscription", price: "1.00", subscriptionInterval: "monthly", sortOrder: -1 },
    { id: 11, courseId: 1, isActive: true, pricingType: "subscription", price: "9.99", subscriptionInterval: "monthly", sortOrder: 0 },
  ] : []); db.seed(schema.digitalProducts, []); db.seed(schema.physicalProducts, []);
  return listCourse360CatalogItems(db, { orgId: 42, baseUrl: "https://fixture-school.course360.app" } as any);
}
describe("source-derived subscription comparison card prices", () => {
  it("renders exact monthly and yearly labels from the real source adapter/shared data builder", async () => {
    const data = createCatalogComparisonData(await sources());
    const before = JSON.stringify(data);
    const view = render(<CatalogComparisonCards d={data} blockId="subscription-price" orgId={42} />);
    const prices = [...view.container.querySelectorAll("[data-card-price]")].map(node => node.textContent);
    expect(prices).toEqual(["$49.99 per month", "EUR 499.99 per year"]);
    expect(prices[1]).not.toMatch(/per month|41\.67/);
    expect(JSON.stringify(data)).toBe(before);
  });
  it("uses the same source Pricing rows as a fallback without changing saved columns", async () => {
    const data: any = createCatalogComparisonData(await sources());
    delete data.columns[0].priceLabel; delete data.columns[1].priceLabel;
    const before = JSON.stringify(data);
    const view = render(<CatalogComparisonCards d={data} blockId="price-rows" orgId={42} />);
    expect([...view.container.querySelectorAll("[data-card-price]")].map(n => n.textContent)).toEqual(["$49.99 per month", "EUR 499.99 per year"]);
    expect(JSON.stringify(data)).toBe(before);
  });
  it("preserves owner-edited saved prices on rerender and hides foreign-school snapshots", async () => {
    const data = createCatalogComparisonData(await sources());
    data.columns[0].priceLabel = "Owner-edited pricing guidance";
    const before = JSON.stringify(data);
    const view = render(<CatalogComparisonCards d={data} blockId="saved-owner-price" orgId={42} />);
    expect(view.container.querySelector("[data-card-price]")?.textContent).toBe("Owner-edited pricing guidance");
    view.rerender(<CatalogComparisonCards d={data} blockId="saved-owner-price" orgId={42} />);
    expect(view.container.querySelector("[data-card-price]")?.textContent).toBe("Owner-edited pricing guidance");
    view.rerender(<CatalogComparisonCards d={data} blockId="saved-owner-price" orgId={777} />);
    expect(view.container.innerHTML).toBe(""); expect(JSON.stringify(data)).toBe(before);
  });
  it.each([
    [{ price: "49.97" }, "$49.97 per month"],
    [{ price: "499.97", subscriptionInterval: "annual" }, "$499.97 per year"],
    [{ price: "49.97", trialDays: 7 }, "$49.97 per month"],
    [{ price: undefined }, "See item details"],
  ])("renders saved primary or conservative invalid fallback %j despite cheaper options", async (patch, expected) => {
    const data = createCatalogComparisonData(await sources(patch, true));
    const before = JSON.stringify(data);
    const view = render(<CatalogComparisonCards d={data} blockId="saved-primary-options" orgId={42} />);
    expect(view.container.querySelector("[data-card-price]")?.textContent).toBe(expected);
    expect(data.rows.find(r => r.feature === "Pricing")?.values[0]).toBe(expected);
    expect(JSON.stringify(data)).toBe(before);
    expect(view.container.querySelector("[data-card-price]")?.textContent).not.toMatch(/free|guarantee|41\.66/i);
  });
});

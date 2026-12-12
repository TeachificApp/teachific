import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { loadSchema } from "./lib/manusSqlImport";
import {
  course360GroupCourses, course360GroupManagers, course360Groups, course360GroupSeats, course360GroupSignupSettings, GROUP_SEAT_TABLE_DDL,
} from "./lib/groupSeats/tables";
import { groupEnrollmentSource, usedSeatCount } from "./lib/groupSeats/service";
import { planIncludesGroupSeats } from "../shared/groupSeatsPlan";

describe("group seats schema", () => {
  const schema = loadSchema();
  for (const table of [course360Groups, course360GroupCourses, course360GroupSeats, course360GroupManagers, course360GroupSignupSettings]) {
    const config = getTableConfig(table);
    it(`startup schema sync creates ${config.name} with every column the code uses`, () => {
      const synced = schema.tables.get(config.name);
      expect(synced, config.name).toBeTruthy();
      expect([...synced!.columns.keys()].sort()).toEqual(config.columns.map((c) => c.name).sort());
    });
    it(`first-use fallback creates ${config.name}`, () => {
      expect(GROUP_SEAT_TABLE_DDL.some((ddl) => ddl.includes(`CREATE TABLE IF NOT EXISTS \`${config.name}\``))).toBe(true);
    });
  }
});

describe("group seats rules", () => {
  it("groups are Pro and above", () => {
    expect(["free", "starter", "builder"].map(planIncludesGroupSeats)).toEqual([false, false, false]);
    expect(["pro", "enterprise"].map(planIncludesGroupSeats)).toEqual([true, true]);
    expect(planIncludesGroupSeats(null)).toBe(false);
  });
  it("taken-back seats free up their place", () => {
    expect(usedSeatCount([{ status: "active" }, { status: "pending" }, { status: "revoked" }])).toBe(2);
  });
  it("tags group enrollments so only group access is removed", () => {
    expect(groupEnrollmentSource(42)).toBe("course360_group:42");
  });
});

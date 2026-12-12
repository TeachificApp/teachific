/**
 * Group seats against a real MySQL database (the whole admin → group admin →
 * member → team purchase flow). Skipped unless GROUP_SEATS_MYSQL_URL points at
 * an empty, throwaway database, e.g.
 *   docker run -d -e MYSQL_ROOT_PASSWORD=pw -e MYSQL_DATABASE=c360 -p 3307:3306 mysql:8.0
 *   GROUP_SEATS_MYSQL_URL=mysql://root:pw@127.0.0.1:3307/c360 npx vitest run server/groupSeats.mysql.test.ts
 */
import { describe, expect, it } from "vitest";

const url = process.env.GROUP_SEATS_MYSQL_URL;

describe.skipIf(!url)("group seats (real MySQL)", () => {
  it("runs the full group flow", async () => {
    process.env.DATABASE_URL = url!;
    const { runSchemaSyncOnly } = await import("./lib/manusSqlImport");
    await runSchemaSyncOnly({ databaseUrl: url! });
    const { getDb } = await import("./db");
    const { appRouter } = await import("./routers");
    const S = await import("../drizzle/schema");
    const T = await import("./lib/groupSeats/tables");
    const { eq, and } = await import("drizzle-orm");
    const db: any = await getDb();
    const ok = (c: unknown, m: string) => expect(c, m).toBeTruthy();
    // seed
    const mk = async (id: number, email: string, role = "member") => db.insert(S.users).values({ id, openId: "o" + id, email, name: "User " + id, role }).onDuplicateKeyUpdate({ set: { email } });
    await mk(1, "admin@school.test", "org_super_admin"); await mk(2, "mgr@client.test"); await mk(3, "amy@client.test"); await mk(4, "outsider@x.test"); await mk(5, "admin2@other.test", "org_super_admin");
    await db.insert(S.organizations).values({ id: 10, name: "Sono School", slug: "sono", ownerId: 1, isActive: true, isPrimary: true }).onDuplicateKeyUpdate({ set: { name: "Sono School" } });
    await db.insert(S.organizations).values({ id: 11, name: "Other School", slug: "other", ownerId: 5, isActive: true }).onDuplicateKeyUpdate({ set: { name: "Other School" } });
    await db.insert(S.orgMembers).values([{ orgId: 10, userId: 1, role: "org_super_admin" }, { orgId: 11, userId: 5, role: "org_super_admin" }]);
    await db.insert(S.userActiveOrg).values([{ userId: 1, orgId: 10 }, { userId: 5, orgId: 11 }]);
    await db.insert(S.orgSubscriptions).values({ orgId: 10, plan: "starter", status: "active", assignedByUserId: 1 });
    await db.insert(S.lmsCourses).values([{ id: 100, orgId: 10, slug: "abd", title: "Abdomen Basics", status: "public", createdByUserId: 1 }, { id: 101, orgId: 10, slug: "vasc", title: "Vascular", status: "public", createdByUserId: 1 }, { id: 200, orgId: 11, slug: "x", title: "Other course", status: "public", createdByUserId: 1 }]);
    const user = async (id: number) => (await db.select().from(S.users).where(eq(S.users.id, id)))[0];
    const req: any = { headers: { host: "sono.course360.app" }, hostname: "sono.course360.app", get: (h: string) => h.toLowerCase() === "host" ? "sono.course360.app" : undefined };
    const caller = async (id: number | null) => appRouter.createCaller({ req, res: {} as any, user: id ? await user(id) : null } as any);

    const admin = await caller(1);
    // Plan gate: starter can't create
    try { await admin.groupSeats.admin.createGroup({ name: "G", seats: 3, courseIds: [100] }); ok(false, "starter blocked"); } catch (e: any) { ok(/Pro plan/.test(e.message), "starter plan is blocked from creating groups: " + e.message.slice(0, 50)); }
    let ov = await admin.groupSeats.admin.overview(); ok(ov.planIncludesGroups === false && ov.canManage === false, "overview reports plan lock");
    await db.update(S.orgSubscriptions).set({ plan: "pro" }).where(eq(S.orgSubscriptions.orgId, 10));
    // cross-school course rejected
    try { await admin.groupSeats.admin.createGroup({ name: "G", seats: 3, courseIds: [200] }); ok(false, "cross course"); } catch (e: any) { ok(/belong to this school/.test(e.message), "another school's course is rejected"); }
    const { id: gid } = await admin.groupSeats.admin.createGroup({ name: "Riverside", seats: 2, courseIds: [100], manager: { email: "MGR@client.test", name: "Mia" } });
    ok(gid > 0, "pro school creates a group");
    const mgr = await caller(2);
    const mine = await mgr.groupSeats.team.myGroups();
    ok(mine.length === 1 && mine[0].id === gid, "existing user added as group admin sees the group in My Team");
    const m = (await db.select().from(S.orgMembers).where(and(eq(S.orgMembers.orgId, 10), eq(S.orgMembers.userId, 2))))[0];
    ok(m?.memberSubRole === "group_manager", "group admin joined the school as group_manager");
    // outsider can't read
    try { await (await caller(4)).groupSeats.team.detail({ groupId: gid }); ok(false, "outsider"); } catch (e: any) { ok(e.code === "FORBIDDEN", "outsider can't open the group"); }
    try { await (await caller(5)).groupSeats.team.detail({ groupId: gid }); ok(false, "other admin"); } catch (e: any) { ok(e.code === "FORBIDDEN", "another school's admin can't open the group"); }
    // invite seats
    let r = await mgr.groupSeats.team.inviteSeats({ groupId: gid, people: [{ email: "amy@client.test", name: "Amy" }, { email: "new@client.test" }] });
    ok(r.invited === 2, "group admin invites 2 people");
    try { await mgr.groupSeats.team.inviteSeats({ groupId: gid, people: [{ email: "third@client.test" }] }); ok(false, "cap"); } catch (e: any) { ok(/No seats left/.test(e.message), "seat limit enforced"); }
    const amySeat = (await db.select().from(T.course360GroupSeats).where(eq(T.course360GroupSeats.email, "amy@client.test")))[0];
    const pv = await (await caller(null)).groupSeats.invite.preview({ token: amySeat.inviteToken });
    ok(pv.found && pv.kind === "seat" && pv.courses[0] === "Abdomen Basics" && !pv.maskedEmail.includes("amy@"), "invite preview works signed out and masks the email");
    try { await (await caller(4)).groupSeats.invite.accept({ token: amySeat.inviteToken }); ok(false, "wrong email"); } catch (e: any) { ok(e.code === "FORBIDDEN", "someone else can't use Amy's invite"); }
    const acc = await (await caller(3)).groupSeats.invite.accept({ token: amySeat.inviteToken });
    ok(acc.kind === "seat" && acc.firstCourseSlug === "abd", "Amy accepts her seat");
    let enr = await db.select().from(S.lmsEnrollments).where(and(eq(S.lmsEnrollments.userId, 3), eq(S.lmsEnrollments.orgId, 10)));
    ok(enr.length === 1 && enr[0].courseId === 100 && enr[0].status === "active" && enr[0].enrollmentType === "full" && enr[0].source === `course360_group:${gid}`, "Amy is enrolled in the group's course");
    // add course → Amy gets it
    await admin.groupSeats.admin.setCourses({ groupId: gid, courseIds: [100, 101] });
    enr = await db.select().from(S.lmsEnrollments).where(and(eq(S.lmsEnrollments.userId, 3), eq(S.lmsEnrollments.orgId, 10)));
    ok(enr.length === 2 && enr.every((e: any) => e.status === "active"), "adding a course to the group enrolls existing seat holders");
    // Amy independently enrolled in 101 elsewhere? Simulate manual enrollment on 101 for outsider later. Detail + progress
    await db.update(S.lmsEnrollments).set({ progressPercent: "50.00" }).where(and(eq(S.lmsEnrollments.userId, 3), eq(S.lmsEnrollments.courseId, 100)));
    const d = await mgr.groupSeats.team.detail({ groupId: gid });
    ok(d.seatCounts.active === 1 && d.seatCounts.pending === 1 && d.seatCounts.available === 0 && d.stats.averageProgress === 25, "group detail counts seats and progress");
    const csv = await mgr.groupSeats.team.exportCsv({ groupId: gid });
    ok(csv.csv.includes("Abdomen Basics") && csv.csv.includes("amy@client.test") && csv.csv.includes(",50,"), "CSV export has members and progress");
    // revoke Amy
    await mgr.groupSeats.team.revokeSeat({ seatId: amySeat.id });
    enr = await db.select().from(S.lmsEnrollments).where(and(eq(S.lmsEnrollments.userId, 3), eq(S.lmsEnrollments.orgId, 10)));
    ok(enr.every((e: any) => e.status === "cancelled"), "taking a seat back removes the group's course access");
    // Independent access kept: user 4 already has active manual enrollment in 100
    await db.insert(S.lmsEnrollments).values({ orgId: 10, userId: 4, courseId: 100, status: "active", enrollmentType: "full", source: "manual" });
    await mgr.groupSeats.team.inviteSeats({ groupId: gid, people: [{ email: "outsider@x.test" }] });
    const oSeat = (await db.select().from(T.course360GroupSeats).where(eq(T.course360GroupSeats.email, "outsider@x.test")))[0];
    await (await caller(4)).groupSeats.invite.accept({ token: oSeat.inviteToken });
    await mgr.groupSeats.team.revokeSeat({ seatId: oSeat.id });
    enr = await db.select().from(S.lmsEnrollments).where(and(eq(S.lmsEnrollments.userId, 4), eq(S.lmsEnrollments.orgId, 10)));
    const e100 = enr.find((e: any) => e.courseId === 100), e101 = enr.find((e: any) => e.courseId === 101);
    ok(e100.status === "active" && e100.source === "manual" && e101.status === "cancelled", "access someone had before the group is kept when their seat is taken back");
    // managers: limit 5, manager can't remove self
    for (const e of ["a@mgr.test", "b@mgr.test", "c@mgr.test", "d@mgr.test"]) await mgr.groupSeats.team.addManager({ groupId: gid, email: e });
    try { await mgr.groupSeats.team.addManager({ groupId: gid, email: "f@mgr.test" }); ok(false, "5 cap"); } catch (e: any) { ok(/at most 5/.test(e.message), "group admin limit of 5"); }
    const myMgr = (await db.select().from(T.course360GroupManagers).where(eq(T.course360GroupManagers.userId, 2)))[0];
    try { await mgr.groupSeats.team.removeManager({ managerId: myMgr.id }); ok(false, "self"); } catch (e: any) { ok(/can't remove yourself/.test(e.message), "a group admin can't remove themselves"); }
    // pause group
    await admin.groupSeats.admin.updateGroup({ groupId: gid, status: "suspended" });
    try { await mgr.groupSeats.team.inviteSeats({ groupId: gid, people: [{ email: "z@zed.test" }] }); ok(false, "paused"); } catch (e: any) { ok(/paused/.test(e.message), "paused group can't hand out seats"); }
    await admin.groupSeats.admin.updateGroup({ groupId: gid, status: "active" });

    // Sign-up flow
    const pub = await caller(null);
    let page = await pub.groupSeats.signup.page();
    ok(page.available === false && page.schoolName === "Sono School", "sign-up page closed by default");
    await admin.groupSeats.admin.saveSignupSettings({ enabled: true, autoApprove: false, courseIds: [101], maxSeats: 10, headline: "Bring your team", description: "" });
    page = await pub.groupSeats.signup.page();
    ok(page.available && page.courses.length === 1 && page.headline === "Bring your team", "sign-up page opens with chosen courses");
    const outsider = await caller(4);
    try { await outsider.groupSeats.signup.submit({ groupName: "X", seats: 50, courseIds: [101] }); ok(false, "max"); } catch (e: any) { ok(/up to 10/.test(e.message), "seat request cap enforced"); }
    try { await outsider.groupSeats.signup.submit({ groupName: "X", seats: 3, courseIds: [100] }); ok(false, "allowed"); } catch (e: any) { ok(/Choose from/.test(e.message), "only allowed courses can be requested"); }
    const sub = await outsider.groupSeats.signup.submit({ groupName: "Night shift", organizationName: "City Hosp", seats: 3, courseIds: [101] });
    ok(sub.status === "pending", "sign-up creates a pending group");
    try { await outsider.groupSeats.team.inviteSeats({ groupId: sub.id, people: [{ email: "q@que.test" }] }); ok(false, "pending"); } catch (e: any) { ok(/waiting for the school/.test(e.message), "pending group can't hand out seats"); }
    await admin.groupSeats.admin.reviewSignup({ groupId: sub.id, decision: "approve", seats: 4 });
    const og = await outsider.groupSeats.team.myGroups();
    ok(og.some((g: any) => g.id === sub.id && g.status === "active" && g.seats === 4), "approved group shows active with adjusted seats for its admin");
    // downgrade: existing access stays, new seats blocked
    await db.update(S.orgSubscriptions).set({ plan: "builder" }).where(eq(S.orgSubscriptions.orgId, 10));
    try { await outsider.groupSeats.team.inviteSeats({ groupId: sub.id, people: [{ email: "q@que.test" }] }); ok(false, "downgrade"); } catch (e: any) { ok(/Pro plan/.test(e.message), "after a downgrade new seats are blocked"); }
    page = await pub.groupSeats.signup.page();
    ok(page.available === false, "after a downgrade the sign-up page closes");
    await db.update(S.orgSubscriptions).set({ plan: "pro" }).where(eq(S.orgSubscriptions.orgId, 10));

    // Team purchase → group
    const { provisionTeamPurchaseGroup, syncGroupAccess } = await import("./lib/groupSeats/service");
    const g2 = await provisionTeamPurchaseGroup(db, { id: "purchase-team-1", orgId: 10, userId: 3, contentType: "course", contentId: 101, seats: 5 });
    const again = await provisionTeamPurchaseGroup(db, { id: "purchase-team-1", orgId: 10, userId: 3, contentType: "course", contentId: 101, seats: 5 });
    ok(g2 && again && g2.id === again.id && g2.seats === 5 && g2.source === "team_purchase", "team purchase becomes one 5-seat group (idempotent)");
    const amy = await caller(3);
    const amyGroups = await amy.groupSeats.team.myGroups();
    const tg = amyGroups.find((g: any) => g.id === g2.id);
    ok(tg && tg.seatCounts.active === 1 && tg.seatCounts.available === 4, "buyer manages the group and holds one seat");
    const buyerSeat = (await db.select().from(T.course360GroupSeats).where(and(eq(T.course360GroupSeats.groupId, g2.id), eq(T.course360GroupSeats.isPurchaser, true))))[0];
    try { await amy.groupSeats.team.revokeSeat({ seatId: buyerSeat.id }); ok(false, "buyer seat"); } catch (e: any) { ok(/bought the team plan/.test(e.message), "buyer's own seat can't be taken back"); }
    // refund → payment hold
    const { course360EntitlementSources } = await import("./lib/course360HostedCheckoutTables");
    await db.insert(course360EntitlementSources).values({ id: "src1", targetId: "t1", purchaseId: "purchase-team-1", orgId: 10, userId: 3, family: "course", resourceId: 101, subscriptionId: null, canonicalValues: "{}", source: "x", status: "active", cutoff: null, updatedAt: new Date() } as any);
    await amy.groupSeats.team.inviteSeats({ groupId: g2.id, people: [{ email: "mgr@client.test" }] });
    const s2 = (await db.select().from(T.course360GroupSeats).where(and(eq(T.course360GroupSeats.groupId, g2.id), eq(T.course360GroupSeats.email, "mgr@client.test"))))[0];
    await mgr.groupSeats.invite.accept({ token: s2.inviteToken });
    let me2 = (await db.select().from(S.lmsEnrollments).where(and(eq(S.lmsEnrollments.userId, 2), eq(S.lmsEnrollments.courseId, 101))))[0];
    ok(me2?.status === "active", "team seat holder gets the purchased course");
    await db.update(course360EntitlementSources).set({ status: "refunded" }).where(eq(course360EntitlementSources.id, "src1"));
    const after = await syncGroupAccess(db, (await db.select().from(T.course360Groups).where(eq(T.course360Groups.id, g2.id)))[0]);
    me2 = (await db.select().from(S.lmsEnrollments).where(and(eq(S.lmsEnrollments.userId, 2), eq(S.lmsEnrollments.courseId, 101))))[0];
    ok(after.status === "payment_hold" && me2.status === "suspended", "refunded team purchase pauses every seat");
    await db.update(course360EntitlementSources).set({ status: "active" }).where(eq(course360EntitlementSources.id, "src1"));
    const back = await syncGroupAccess(db, (await db.select().from(T.course360Groups).where(eq(T.course360Groups.id, g2.id)))[0]);
    me2 = (await db.select().from(S.lmsEnrollments).where(and(eq(S.lmsEnrollments.userId, 2), eq(S.lmsEnrollments.courseId, 101))))[0];
    ok(back.status === "active" && me2.status === "active", "payment restored turns seats back on");
    // Other school admin's overview is empty
    const o2 = await (await caller(5)).groupSeats.admin.overview();
    ok(o2.groups.length === 0, "another school's admin sees none of these groups");
  }, 120_000);
});

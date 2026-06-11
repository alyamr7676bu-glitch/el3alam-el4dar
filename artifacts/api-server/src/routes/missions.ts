import { Router } from "express";
import { eq, and, gte, inArray, lt } from "drizzle-orm";
import { db } from "@workspace/db";
import { playersTable, missionTemplatesTable, playerMissionsTable } from "@workspace/db";
import { getCairoDayStart, getCairoWeekStart, isSameDay, isSameWeek } from "../lib/gameLogic.js";

export const missionsRouter = Router();

async function ensureMissionsSeeded() {
  const existing = await db.select().from(missionTemplatesTable);
  if (existing.length > 0) return;

  await db.insert(missionTemplatesTable).values([
    // Daily missions
    { type: "daily", title: "لص اليوم",       description: "اسرق بنجاح مرة واحدة",         requirementType: "steal_success", requirementCount: 1,  reward: 25,  rewardType: "cash" },
    { type: "daily", title: "المحقق",          description: "اكتشف السارق مرة واحدة",        requirementType: "court_success", requirementCount: 1,  reward: 30,  rewardType: "cash" },
    { type: "daily", title: "المتداول",         description: "تداول مرة واحدة وانجح",         requirementType: "trade_win",     requirementCount: 1,  reward: 20,  rewardType: "cash" },
    { type: "daily", title: "الحضور اليومي",   description: "كن أونلاين لمدة ساعة كاملة",   requirementType: "online_hours",  requirementCount: 60, reward: 100, rewardType: "cash" },
    { type: "daily", title: "المصرفي",          description: "أودع مبلغاً في البنك",           requirementType: "bank_deposit",  requirementCount: 1,  reward: 15,  rewardType: "cash" },
    { type: "daily", title: "بائع اليوم",      description: "بع أصلاً واحداً من استثماراتك", requirementType: "invest_sell",   requirementCount: 1,  reward: 20,  rewardType: "cash" },
    { type: "daily", title: "نشاط السوق",      description: "اشترِ أصلاً واحداً من السوق",   requirementType: "invest_buy",    requirementCount: 1,  reward: 15,  rewardType: "cash" },
    { type: "daily", title: "سائق اليوم",      description: "شارك في سباق سيارات",           requirementType: "race_join",     requirementCount: 1,  reward: 30,  rewardType: "cash" },
    { type: "daily", title: "بطل السباق",      description: "افوز في سباق سيارات",           requirementType: "race_win",      requirementCount: 1,  reward: 60,  rewardType: "cash" },
    // Weekly missions
    { type: "weekly", title: "عصابة اللصوص",   description: "اسرق بنجاح 7 مرات هذا الأسبوع",        requirementType: "steal_success", requirementCount: 7,    reward: 300, rewardType: "cash" },
    { type: "weekly", title: "المحقق المميز",   description: "اكتشف السارق 7 مرات هذا الأسبوع",       requirementType: "court_success", requirementCount: 7,    reward: 300, rewardType: "cash" },
    { type: "weekly", title: "المنافس",          description: "شارك في 10 مسابقات هذا الأسبوع",        requirementType: "comp_participate", requirementCount: 10, reward: 150, rewardType: "cash" },
    { type: "weekly", title: "بطل المسابقات",   description: "افوز في 7 مسابقات هذا الأسبوع",         requirementType: "comp_win",      requirementCount: 7,    reward: 250, rewardType: "cash" },
    { type: "weekly", title: "التاجر الذكي",    description: "تداول وانجح 15 مرة هذا الأسبوع",        requirementType: "trade_win",     requirementCount: 15,   reward: 200, rewardType: "cash" },
    { type: "weekly", title: "ملك التداول",     description: "تداول 25 مرة هذا الأسبوع",              requirementType: "trade_any",     requirementCount: 25,   reward: 200, rewardType: "cash" },
    { type: "weekly", title: "المواظب",          description: "كن أونلاين 30 ساعة هذا الأسبوع",        requirementType: "online_hours",  requirementCount: 1800, reward: 500, rewardType: "cash" },
    { type: "weekly", title: "المستثمر",         description: "اشترِ 15 أصلاً من السوق هذا الأسبوع",   requirementType: "invest_buy",    requirementCount: 15,   reward: 300, rewardType: "cash" },
    { type: "weekly", title: "البنكي المحترف",  description: "أودع في البنك 10 مرات هذا الأسبوع",     requirementType: "bank_deposit",  requirementCount: 10,   reward: 150, rewardType: "cash" },
    { type: "weekly", title: "ملك السباق",      description: "افوز في 3 سباقات هذا الأسبوع",          requirementType: "race_win",      requirementCount: 3,    reward: 400, rewardType: "cash" },
  ]);
}

// Assign (or reassign each new period) 3 random missions of a given type
async function assignMissions(playerId: number, type: "daily" | "weekly") {
  const periodStart = type === "daily" ? getCairoDayStart() : getCairoWeekStart();

  // Get all templates of this type
  const templates = await db.select().from(missionTemplatesTable)
    .where(and(eq(missionTemplatesTable.type, type), eq(missionTemplatesTable.isActive, true)));
  if (templates.length === 0) return;

  const templateIds = templates.map(t => t.id);

  // Check for missions of this type already assigned this period
  const currentPeriodMissions = await db.select().from(playerMissionsTable)
    .where(and(
      eq(playerMissionsTable.playerId, playerId),
      inArray(playerMissionsTable.templateId, templateIds),
      gte(playerMissionsTable.periodStart, periodStart)
    ));

  if (currentPeriodMissions.length >= 3) return; // already have 3 for this period

  // Delete OLD unclaimed missions of this type from previous periods
  const oldMissions = await db.select().from(playerMissionsTable)
    .where(and(
      eq(playerMissionsTable.playerId, playerId),
      inArray(playerMissionsTable.templateId, templateIds),
      lt(playerMissionsTable.periodStart, periodStart),
      eq(playerMissionsTable.claimed, false)
    ));
  for (const old of oldMissions) {
    await db.delete(playerMissionsTable).where(eq(playerMissionsTable.id, old.id));
  }

  // Pick 3 random unique missions not already assigned this period
  const assignedIds = currentPeriodMissions.map(m => m.templateId);
  const available = templates.filter(t => !assignedIds.includes(t.id));
  const shuffled = available.sort(() => Math.random() - 0.5).slice(0, 3 - currentPeriodMissions.length);

  for (const t of shuffled) {
    await db.insert(playerMissionsTable).values({ playerId, templateId: t.id, progress: 0, periodStart });
  }
}

export { assignMissions };

// GET /game/missions/:playerId
missionsRouter.get("/:playerId", async (req, res) => {
  const playerId = Number(req.params.playerId);
  await ensureMissionsSeeded();
  await upgradeWeeklyMissions();

  const dayStart  = getCairoDayStart();
  const weekStart = getCairoWeekStart();

  // Auto-assign (or reassign if new period)
  await assignMissions(playerId, "daily");
  await assignMissions(playerId, "weekly");

  const templates = await db.select().from(missionTemplatesTable);

  // Fetch daily missions for TODAY only
  const dailyTemplateIds = templates.filter(t => t.type === "daily").map(t => t.id);
  const weeklyTemplateIds = templates.filter(t => t.type === "weekly").map(t => t.id);

  const dailyAssignments = dailyTemplateIds.length > 0
    ? await db.select().from(playerMissionsTable)
        .where(and(
          eq(playerMissionsTable.playerId, playerId),
          inArray(playerMissionsTable.templateId, dailyTemplateIds),
          gte(playerMissionsTable.periodStart, dayStart)
        ))
    : [];

  const weeklyAssignments = weeklyTemplateIds.length > 0
    ? await db.select().from(playerMissionsTable)
        .where(and(
          eq(playerMissionsTable.playerId, playerId),
          inArray(playerMissionsTable.templateId, weeklyTemplateIds),
          gte(playerMissionsTable.periodStart, weekStart)
        ))
    : [];

  const allAssignments = [...dailyAssignments, ...weeklyAssignments];

  const result = allAssignments.map(a => {
    const t = templates.find(tt => tt.id === a.templateId);
    if (!t) return null;
    return {
      id: a.id,
      type: t.type,
      title: t.title,
      description: t.description,
      requirementType: t.requirementType,
      requirementCount: t.requirementCount,
      reward: t.reward,
      rewardType: t.rewardType,
      progress: a.progress,
      completed: a.completed,
      claimed: a.claimed,
      periodStart: a.periodStart.toISOString(),
    };
  }).filter(Boolean);

  res.json(result);
});

// POST /game/missions/claim
missionsRouter.post("/claim", async (req, res) => {
  const { playerId, missionId } = req.body;
  if (!playerId || !missionId) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }

  const assignment = await db.select().from(playerMissionsTable)
    .where(and(eq(playerMissionsTable.id, missionId), eq(playerMissionsTable.playerId, playerId)))
    .then(r => r[0] ?? null);

  if (!assignment) { res.json({ success: false, message: "المهمة غير موجودة" }); return; }
  if (!assignment.completed) { res.json({ success: false, message: "لم تكتمل المهمة بعد" }); return; }
  if (assignment.claimed) { res.json({ success: false, message: "تم استلام المكافأة بالفعل" }); return; }

  const template = await db.select().from(missionTemplatesTable).where(eq(missionTemplatesTable.id, assignment.templateId)).then(r => r[0] ?? null);
  if (!template) { res.json({ success: false, message: "قالب المهمة غير موجود" }); return; }

  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }

  await db.update(playerMissionsTable).set({ claimed: true }).where(eq(playerMissionsTable.id, missionId));
  await db.update(playersTable).set({ cash: player.cash + template.reward }).where(eq(playersTable.id, playerId));

  res.json({ success: true, message: `مبروك! حصلت على ${template.reward}$ مكافأة "${template.title}"!` });
});

// GET /admin/missions/templates — list all templates
missionsRouter.get("/admin/templates", async (req, res) => {
  const templates = await db.select().from(missionTemplatesTable);
  res.json(templates);
});

// POST /admin/missions/add
missionsRouter.post("/admin/add", async (req, res) => {
  const { code, type, title, description, requirementType, requirementCount, reward, rewardType } = req.body;
  const ADMIN_CODE = process.env.ADMIN_CODE ?? "0459457463465";
  if (code !== ADMIN_CODE) { res.status(403).json({ success: false, message: "كود المشرف غير صحيح" }); return; }
  if (!type || !title || !description || !requirementType || !requirementCount || !reward) {
    res.status(400).json({ success: false, message: "بيانات غير مكتملة" }); return;
  }
  const [tmpl] = await db.insert(missionTemplatesTable).values({
    type, title, description, requirementType,
    requirementCount: Number(requirementCount),
    reward: Number(reward),
    rewardType: rewardType ?? "cash",
    isActive: true,
  }).returning();
  res.json({ success: true, message: `تمت إضافة مهمة "${title}"`, template: tmpl });
});

// POST /admin/missions/toggle
missionsRouter.post("/admin/toggle", async (req, res) => {
  const { code, templateId } = req.body;
  const ADMIN_CODE = process.env.ADMIN_CODE ?? "0459457463465";
  if (code !== ADMIN_CODE) { res.status(403).json({ success: false, message: "كود المشرف غير صحيح" }); return; }
  const tmpl = await db.select().from(missionTemplatesTable).where(eq(missionTemplatesTable.id, Number(templateId))).then(r => r[0] ?? null);
  if (!tmpl) { res.json({ success: false, message: "قالب غير موجود" }); return; }
  await db.update(missionTemplatesTable).set({ isActive: !tmpl.isActive }).where(eq(missionTemplatesTable.id, tmpl.id));
  res.json({ success: true, message: `المهمة ${!tmpl.isActive ? "فُعِّلت" : "عُطِّلت"}` });
});

// Exported helper to update mission progress
export async function incrementMission(playerId: number, requirementType: string, count = 1) {
  const dayStart  = getCairoDayStart();
  const weekStart = getCairoWeekStart();

  const assignments = await db.select().from(playerMissionsTable)
    .where(and(eq(playerMissionsTable.playerId, playerId), eq(playerMissionsTable.claimed, false)));

  for (const a of assignments) {
    const template = await db.select().from(missionTemplatesTable).where(eq(missionTemplatesTable.id, a.templateId)).then(r => r[0]);
    if (!template || template.requirementType !== requirementType) continue;
    if (a.completed) continue;

    // Check period validity: only count for missions in current period
    const periodOk = template.type === "daily"
      ? new Date(a.periodStart).getTime() >= dayStart.getTime()
      : new Date(a.periodStart).getTime() >= weekStart.getTime();
    if (!periodOk) continue;

    const newProgress = Math.min(a.progress + count, template.requirementCount);
    const completed = newProgress >= template.requirementCount;
    await db.update(playerMissionsTable)
      .set({ progress: newProgress, completed })
      .where(eq(playerMissionsTable.id, a.id));
  }
}

// Upgrade weekly missions to current hard values (idempotent)
const WEEKLY_HARD_VALUES: Record<string, { description: string; requirementCount: number; reward: number }> = {
  "عصابة اللصوص":   { description: "اسرق بنجاح 7 مرات هذا الأسبوع",          requirementCount: 7,    reward: 300 },
  "المحقق المميز":  { description: "اكتشف السارق 7 مرات هذا الأسبوع",         requirementCount: 7,    reward: 300 },
  "المنافس":         { description: "شارك في 10 مسابقات هذا الأسبوع",          requirementCount: 10,   reward: 150 },
  "بطل المسابقات":  { description: "افوز في 7 مسابقات هذا الأسبوع",           requirementCount: 7,    reward: 250 },
  "التاجر الذكي":   { description: "تداول وانجح 15 مرة هذا الأسبوع",          requirementCount: 15,   reward: 200 },
  "ملك التداول":    { description: "تداول 25 مرة هذا الأسبوع",                requirementCount: 25,   reward: 200 },
  "المواظب":         { description: "كن أونلاين 30 ساعة هذا الأسبوع",          requirementCount: 1800, reward: 500 },
  "المستثمر":        { description: "اشترِ 15 أصلاً من السوق هذا الأسبوع",     requirementCount: 15,   reward: 300 },
  "البنكي المحترف": { description: "أودع في البنك 10 مرات هذا الأسبوع",       requirementCount: 10,   reward: 150 },
};

export async function upgradeWeeklyMissions() {
  const weeklies = await db.select().from(missionTemplatesTable)
    .where(eq(missionTemplatesTable.type, "weekly"));
  for (const row of weeklies) {
    const target = WEEKLY_HARD_VALUES[row.title];
    if (!target) continue;
    if (row.requirementCount !== target.requirementCount || row.reward !== target.reward) {
      await db.update(missionTemplatesTable)
        .set({ requirementCount: target.requirementCount, reward: target.reward, description: target.description })
        .where(eq(missionTemplatesTable.id, row.id));
    }
  }
}

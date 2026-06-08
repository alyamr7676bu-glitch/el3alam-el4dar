import { Router } from "express";
import { eq, and, gte, inArray } from "drizzle-orm";
import { db } from "@workspace/db";
import { playersTable, missionTemplatesTable, playerMissionsTable } from "@workspace/db";

export const missionsRouter = Router();

function getWeekStart(): Date {
  const now = new Date();
  const day = now.getDay(); // 0=Sun
  const diff = now.getDate() - day;
  const start = new Date(now.setDate(diff));
  start.setHours(0, 0, 0, 0);
  return start;
}

function getDayStart(): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

function isSameWeek(a: Date, b: Date): boolean {
  const wa = getWeekStartOf(a);
  const wb = getWeekStartOf(b);
  return wa.getTime() === wb.getTime();
}

function getWeekStartOf(d: Date): Date {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = copy.getDate() - day;
  copy.setDate(diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

async function ensureMissionsSeeded() {
  const existing = await db.select().from(missionTemplatesTable);
  if (existing.length > 0) return;

  await db.insert(missionTemplatesTable).values([
    // Daily missions
    { type: "daily", title: "لص اليوم", description: "اسرق بنجاح مرة واحدة", requirementType: "steal_success", requirementCount: 1, reward: 25, rewardType: "cash" },
    { type: "daily", title: "المحقق", description: "اكتشف السارق مرة واحدة", requirementType: "court_success", requirementCount: 1, reward: 30, rewardType: "cash" },
    { type: "daily", title: "المتداول", description: "تداول مرة واحدة وانجح", requirementType: "trade_win", requirementCount: 1, reward: 20, rewardType: "cash" },
    { type: "daily", title: "الحضور اليومي", description: "كن أونلاين لمدة ساعة كاملة", requirementType: "online_hours", requirementCount: 60, reward: 100, rewardType: "cash" },
    { type: "daily", title: "المصرفي", description: "أودع مبلغاً في البنك", requirementType: "bank_deposit", requirementCount: 1, reward: 15, rewardType: "cash" },
    { type: "daily", title: "بائع اليوم", description: "بع أصلاً واحداً من استثماراتك", requirementType: "invest_sell", requirementCount: 1, reward: 20, rewardType: "cash" },
    { type: "daily", title: "نشاط السوق", description: "اشترِ أصلاً واحداً من السوق", requirementType: "invest_buy", requirementCount: 1, reward: 15, rewardType: "cash" },
    // Weekly missions (hard)
    { type: "weekly", title: "عصابة اللصوص", description: "اسرق بنجاح 7 مرات هذا الأسبوع", requirementType: "steal_success", requirementCount: 7, reward: 300, rewardType: "cash" },
    { type: "weekly", title: "المحقق المميز", description: "اكتشف السارق 7 مرات هذا الأسبوع", requirementType: "court_success", requirementCount: 7, reward: 300, rewardType: "cash" },
    { type: "weekly", title: "المنافس", description: "شارك في 10 مسابقات هذا الأسبوع", requirementType: "comp_participate", requirementCount: 10, reward: 150, rewardType: "cash" },
    { type: "weekly", title: "بطل المسابقات", description: "افوز في 7 مسابقات هذا الأسبوع", requirementType: "comp_win", requirementCount: 7, reward: 250, rewardType: "cash" },
    { type: "weekly", title: "التاجر الذكي", description: "تداول وانجح 15 مرة هذا الأسبوع", requirementType: "trade_win", requirementCount: 15, reward: 200, rewardType: "cash" },
    { type: "weekly", title: "ملك التداول", description: "تداول 25 مرة هذا الأسبوع", requirementType: "trade_any", requirementCount: 25, reward: 200, rewardType: "cash" },
    { type: "weekly", title: "المواظب", description: "كن أونلاين 30 ساعة هذا الأسبوع", requirementType: "online_hours", requirementCount: 1800, reward: 500, rewardType: "cash" },
    { type: "weekly", title: "المستثمر", description: "اشترِ 15 أصلاً من السوق هذا الأسبوع", requirementType: "invest_buy", requirementCount: 15, reward: 300, rewardType: "cash" },
    { type: "weekly", title: "البنكي المحترف", description: "أودع في البنك 10 مرات هذا الأسبوع", requirementType: "bank_deposit", requirementCount: 10, reward: 150, rewardType: "cash" },
  ]);
}

// Update weekly mission templates to current hard values (runs once at startup)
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

async function upgradeWeeklyMissions() {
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

// Assign 3 random missions of a given type to a player for the current period
async function assignMissions(playerId: number, type: "daily" | "weekly") {
  const periodStart = type === "daily" ? getDayStart() : getWeekStart();

  // Check existing
  const existing = await db.select().from(playerMissionsTable)
    .where(and(eq(playerMissionsTable.playerId, playerId), gte(playerMissionsTable.periodStart, periodStart)));

  const existingTypes = existing.map(e => e.templateId);
  const templates = await db.select().from(missionTemplatesTable)
    .where(and(eq(missionTemplatesTable.type, type), eq(missionTemplatesTable.isActive, true)));

  const alreadyAssigned = existing.filter(e => {
    const t = templates.find(tt => tt.id === e.templateId);
    return t?.type === type;
  });

  if (alreadyAssigned.length >= 3) return; // already have 3

  // Pick 3 random unique ones not already assigned
  const available = templates.filter(t => !existingTypes.includes(t.id));
  const shuffled = available.sort(() => Math.random() - 0.5).slice(0, 3 - alreadyAssigned.length);

  for (const t of shuffled) {
    await db.insert(playerMissionsTable).values({ playerId, templateId: t.id, progress: 0, periodStart });
  }
}

export { upgradeWeeklyMissions };

// GET /game/missions/:playerId
missionsRouter.get("/:playerId", async (req, res) => {
  const playerId = Number(req.params.playerId);
  await ensureMissionsSeeded();

  const dayStart = getDayStart();
  const weekStart = getWeekStart();

  // Auto-assign if needed
  await assignMissions(playerId, "daily");
  await assignMissions(playerId, "weekly");

  // Fetch all assigned missions for this period
  const assignments = await db.select().from(playerMissionsTable)
    .where(and(eq(playerMissionsTable.playerId, playerId), gte(playerMissionsTable.periodStart, weekStart)));

  const templates = await db.select().from(missionTemplatesTable);

  const result = assignments.map(a => {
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

// Exported helper to update mission progress
export async function incrementMission(playerId: number, requirementType: string, count = 1) {
  const weekStart = getWeekStart();
  const dayStart = getDayStart();

  const assignments = await db.select().from(playerMissionsTable)
    .where(and(eq(playerMissionsTable.playerId, playerId), eq(playerMissionsTable.claimed, false)));

  for (const a of assignments) {
    const template = await db.select().from(missionTemplatesTable).where(eq(missionTemplatesTable.id, a.templateId)).then(r => r[0]);
    if (!template || template.requirementType !== requirementType) continue;
    if (a.completed) continue;

    // Check period validity
    const periodOk = template.type === "daily"
      ? isSameDay(new Date(a.periodStart), dayStart)
      : isSameWeek(new Date(a.periodStart), weekStart);
    if (!periodOk) continue;

    const newProgress = Math.min(a.progress + count, template.requirementCount);
    const completed = newProgress >= template.requirementCount;
    await db.update(playerMissionsTable)
      .set({ progress: newProgress, completed })
      .where(eq(playerMissionsTable.id, a.id));
  }
}

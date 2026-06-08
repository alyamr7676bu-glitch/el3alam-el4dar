import { Router } from "express";
import { db } from "@workspace/db";
import { playersTable, playerInvestmentsTable, gameEventsTable, pendingPlayersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import {
  JoinGameBody,
  GetPlayerParams,
  RegisterPlayerBody,
  LoginPlayerBody,
} from "@workspace/api-zod";
import { getJobForLevel, getLevelFromXP, hasLoanPenalty } from "../lib/gameLogic.js";

export const playersRouter = Router();

async function buildPlayerResponse(
  player: typeof playersTable.$inferSelect,
  opts: { maskBalance?: boolean; includeBankPassword?: boolean } = {}
) {
  const investments = await db
    .select()
    .from(playerInvestmentsTable)
    .where(eq(playerInvestmentsTable.playerId, player.id));

  const level = getLevelFromXP(player.xp);
  const job = getJobForLevel(level);
  const hackerActive = !!(player.hackerUntil && new Date(player.hackerUntil) > new Date());
  const protectionActive = !!(player.protectionUntil && new Date(player.protectionUntil) > new Date());
  const isOnline = !!(player.lastActiveAt && new Date().getTime() - new Date(player.lastActiveAt).getTime() < 3 * 60 * 1000);

  return {
    id: player.id,
    username: player.username,
    cash: opts.maskBalance ? 0 : player.cash,
    bankBalance: opts.maskBalance ? 0 : player.bankBalance,
    xp: player.xp,
    level,
    job: job.name,
    salary: job.salary,
    hasHacker: hackerActive,
    hackerUntil: player.hackerUntil?.toISOString() ?? null,
    protectionUntil: player.protectionUntil?.toISOString() ?? null,
    balanceHidden: opts.maskBalance ?? false,
    stealsUsedToday: player.stealsUsedToday,
    lastSalaryAt: player.lastSalaryAt?.toISOString() ?? null,
    hasBankAccount: player.hasBankAccount,
    isOnline,
    hackerSuperStealsUsed: player.hackerSuperStealsUsed,
    bankPassword: opts.includeBankPassword ? player.bankPassword : undefined,
    imageUrl: player.imageUrl,
    loanAmount: player.loanAmount,
    loanTakenAt: player.loanTakenAt?.toISOString() ?? null,
    loanRepaid: player.loanRepaid,
    hasLoanPenalty: hasLoanPenalty(player),
    investments: investments
      .filter((i) => i.quantity > 0)
      .map((i) => ({
        assetKey: i.assetKey,
        quantity: i.quantity,
        avgBuyPrice: i.avgBuyPrice,
      })),
  };
}

// POST /players/join
playersRouter.post("/join", async (req, res) => {
  const parsed = JoinGameBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input" });
    return;
  }

  const { username } = parsed.data;

  let player = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.username, username))
    .then((r) => r[0] ?? null);

  if (!player) {
    const [created] = await db
      .insert(playersTable)
      .values({ username, cash: 100, bankBalance: 0 })
      .returning();
    player = created;

    await db.insert(gameEventsTable).values({
      type: "join",
      description: `${username} انضم للعبة بـ 100$`,
      relatedPlayerId: player.id,
    });
  }

  res.json(await buildPlayerResponse(player));
});

// POST /players/register — creates a pending approval request; admin must approve before the player can login
playersRouter.post("/register", async (req, res) => {
  const parsed = RegisterPlayerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "بيانات غير صحيحة — اسم المستخدم يجب أن يكون حرفين على الأقل وكلمة السر 4 أحرف على الأقل" });
    return;
  }
  const { username, password } = parsed.data;

  // Check existing approved player
  const existingPlayer = await db.select().from(playersTable).where(eq(playersTable.username, username)).then(r => r[0] ?? null);
  if (existingPlayer) {
    res.json({ success: false, message: "اسم المستخدم محجوز، اختر اسماً آخر" });
    return;
  }

  // Check existing pending request
  const existingPending = await db.select().from(pendingPlayersTable).where(eq(pendingPlayersTable.username, username)).then(r => r[0] ?? null);
  if (existingPending) {
    res.json({ success: false, message: "طلبك قيد المراجعة من قِبَل المشرف. يُرجى الانتظار ✋" });
    return;
  }

  const hashed = await bcrypt.hash(password, 10);
  await db.insert(pendingPlayersTable).values({ username, password: hashed });

  res.json({ success: true, message: "✅ تم إرسال طلبك! سيتحقق المشرف منه قريباً ويفعّل حسابك. تواصل معه لمتابعة الطلب." });
});

// POST /players/login
playersRouter.post("/login", async (req, res) => {
  const parsed = LoginPlayerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "بيانات غير صحيحة" });
    return;
  }
  const { username, password } = parsed.data;

  const player = await db.select().from(playersTable).where(eq(playersTable.username, username)).then(r => r[0] ?? null);
  if (!player) {
    res.json({ success: false, message: "اسم المستخدم غير موجود" });
    return;
  }

  // Support legacy accounts without password
  if (!player.password) {
    res.json({ success: false, message: "هذا الحساب قديم، تواصل مع المشرف لإعادة تعيين كلمة السر" });
    return;
  }

  const match = await bcrypt.compare(password, player.password);
  if (!match) {
    res.json({ success: false, message: "كلمة السر خاطئة" });
    return;
  }

  res.json({ success: true, message: "مرحباً بعودتك!", player: await buildPlayerResponse(player) });
});

// GET /players
playersRouter.get("/", async (_req, res) => {
  // Update lastActiveAt for all players (mark as recently checked)
  const players = await db.select().from(playersTable).orderBy(playersTable.xp);

  const result = await Promise.all(players.map((p) => {
    const protectionActive = !!(p.protectionUntil && new Date(p.protectionUntil) > new Date());
    return buildPlayerResponse(p, { maskBalance: protectionActive });
  }));
  result.sort((a, b) => b.xp - a.xp);

  res.json(result);
});

// GET /players/:playerId
playersRouter.get("/:playerId", async (req, res) => {
  const parsed = GetPlayerParams.safeParse({ playerId: Number(req.params.playerId) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid player ID" });
    return;
  }

  // Update lastActiveAt
  await db.update(playersTable).set({ lastActiveAt: new Date() }).where(eq(playersTable.id, parsed.data.playerId));

  const player = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.id, parsed.data.playerId))
    .then((r) => r[0] ?? null);

  if (!player) {
    res.status(404).json({ error: "Player not found" });
    return;
  }

  res.json(await buildPlayerResponse(player));
});

export { buildPlayerResponse };

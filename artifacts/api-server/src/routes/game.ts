import { Router } from "express";
import { db } from "@workspace/db";
import {
  playersTable,
  playerInvestmentsTable,
  marketPricesTable,
  gameEventsTable,
} from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  StealFromPlayerBody,
  FileCourtBody,
  BankOpenBody,
  BankDepositBody,
  BankWithdrawBody,
  TradeBody,
  BuyInvestmentBody,
  SellInvestmentBody,
  BuyHackerBody,
  BuyProtectionBody,
  ClaimSalaryBody,
} from "@workspace/api-zod";
import {
  STEAL_AMOUNT,
  STEAL_XP,
  COURT_REWARD,
  COURT_XP,
  COURT_WRONG_FINE,
  BANK_OPEN_FEE,
  BANK_TAX,
  BANK_MAX,
  HACKER_COST,
  HACKER_DAYS,
  PROTECTION_COST,
  PROTECTION_DAYS,
  LOAN_CHANGE_PASSWORD_COST,
  LOAN_MAX,
  LOAN_DAYS_UNTIL_PENALTY,
  getJobForLevel,
  getLevelFromXP,
  isSameDay,
  hasLoanPenalty,
} from "../lib/gameLogic.js";
import { buildPlayerResponse } from "./players.js";
import { ensureMarketSeeded } from "./market.js";

export const gameRouter = Router();

function ok(message: string, player?: object, data?: object) {
  return { success: true, message, ...(player ? { player } : {}), ...(data ? { data } : {}) };
}
function fail(message: string) {
  return { success: false, message };
}

async function getPlayer(id: number) {
  return db.select().from(playersTable).where(eq(playersTable.id, id)).then((r) => r[0] ?? null);
}

function checkLoanPenalty(player: typeof playersTable.$inferSelect): string | null {
  if (hasLoanPenalty(player)) {
    return "ممنوع! لديك قرض غير مسدد منذ يومين. يمكنك السحب من البنك فقط حتى تسدد القرض";
  }
  return null;
}

async function resetStealsIfNewDay(player: typeof playersTable.$inferSelect) {
  const now = new Date();
  if (!player.lastStealResetAt || !isSameDay(player.lastStealResetAt, now)) {
    await db
      .update(playersTable)
      .set({ stealsUsedToday: 0, lastStealResetAt: now })
      .where(eq(playersTable.id, player.id));
    player.stealsUsedToday = 0;
  }
}

async function logEvent(type: string, description: string, relatedPlayerId?: number) {
  await db.insert(gameEventsTable).values({ type, description, relatedPlayerId });
}

// POST /game/steal
gameRouter.post("/steal", async (req, res) => {
  const parsed = StealFromPlayerBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const { attackerId, targetId } = parsed.data;
  if (attackerId === targetId) { res.json(fail("لا يمكنك سرقة نفسك")); return; }

  const attacker = await getPlayer(attackerId);
  const target   = await getPlayer(targetId);
  if (!attacker || !target) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(attacker);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  await resetStealsIfNewDay(attacker);
  const hackerActive = !!(attacker.hackerUntil && new Date(attacker.hackerUntil) > new Date());
  const maxSteals = hackerActive ? 3 : 1;
  if (attacker.stealsUsedToday >= maxSteals) {
    res.json(fail("لقد استنفذت سرقاتك اليوم"));
    return;
  }

  // Check protection
  if (target.protectionUntil && new Date(target.protectionUntil) > new Date()) {
    await db.update(playersTable).set({ cash: attacker.cash - STEAL_AMOUNT }).where(eq(playersTable.id, attackerId));
    await db.update(playersTable).set({ cash: target.cash + STEAL_AMOUNT }).where(eq(playersTable.id, targetId));
    await logEvent("protection", `${attacker.username} حاول سرقة ${target.username} لكن الحماية نجحت! خسر ${STEAL_AMOUNT}$`, attackerId);
    const updated = await getPlayer(attackerId);
    res.json(ok(`${target.username} محمي! دفعت ${STEAL_AMOUNT}$ كعقوبة`, await buildPlayerResponse(updated!)));
    return;
  }

  // Hacker 3rd steal = 25% of target cash
  const stealNum = attacker.stealsUsedToday + 1;
  const isHackerThirdSteal = hackerActive && stealNum === 3;
  const stolenAmount = isHackerThirdSteal
    ? Math.floor(target.cash * 0.25)
    : STEAL_AMOUNT;

  if (target.cash < stolenAmount) {
    res.json(fail("الضحية ليس لديها ما يكفي من المال")); return;
  }

  const newXP = attacker.xp + STEAL_XP;
  const newLevel = getLevelFromXP(newXP);

  await db.update(playersTable)
    .set({
      cash: attacker.cash + stolenAmount,
      xp: newXP,
      level: newLevel,
      stealsUsedToday: attacker.stealsUsedToday + 1,
      lastStealResetAt: attacker.lastStealResetAt ?? new Date(),
    })
    .where(eq(playersTable.id, attackerId));

  await db.update(playersTable)
    .set({ cash: target.cash - stolenAmount, lastStolenBy: attackerId })
    .where(eq(playersTable.id, targetId));

  const updated = await getPlayer(attackerId);
  res.json(ok(`سرقت ${stolenAmount}$ من ${target.username} بنجاح! +${STEAL_XP} XP`, await buildPlayerResponse(updated!)));
});

// POST /game/court
gameRouter.post("/court", async (req, res) => {
  const parsed = FileCourtBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const { plaintiffId, suspectId } = parsed.data;
  const plaintiff = await getPlayer(plaintiffId);
  const suspect   = await getPlayer(suspectId);
  if (!plaintiff || !suspect) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(plaintiff);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  // Check if suspect is really the last thief
  const latestTarget = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.id, plaintiffId))
    .then((r) => r[0]);

  const actualThiefId = latestTarget?.lastStolenBy;

  if (actualThiefId === suspectId) {
    // Correct! Get money back from suspect
    const stolenAmount = STEAL_AMOUNT;
    const newXP = plaintiff.xp + COURT_XP;
    const newLevel = getLevelFromXP(newXP);

    await db.update(playersTable)
      .set({ cash: plaintiff.cash + stolenAmount + COURT_REWARD, xp: newXP, level: newLevel, lastStolenBy: null })
      .where(eq(playersTable.id, plaintiffId));

    await db.update(playersTable)
      .set({ cash: Math.max(0, suspect.cash - stolenAmount) })
      .where(eq(playersTable.id, suspectId));

    const updated = await getPlayer(plaintiffId);
    res.json(ok(`نجحت! ${suspect.username} هو السارق. استرددت ${stolenAmount + COURT_REWARD}$ + ${COURT_XP} XP`, await buildPlayerResponse(updated!)));
  } else {
    // Wrong accusation
    await db.update(playersTable)
      .set({ cash: plaintiff.cash - COURT_WRONG_FINE })
      .where(eq(playersTable.id, plaintiffId));

    await db.update(playersTable)
      .set({ cash: suspect.cash + COURT_WRONG_FINE })
      .where(eq(playersTable.id, suspectId));

    const updated = await getPlayer(plaintiffId);
    res.json(ok(`اتهام خاطئ! دفعت ${COURT_WRONG_FINE}$ لـ${suspect.username}`, await buildPlayerResponse(updated!)));
  }
});

// POST /game/bank/open
gameRouter.post("/bank/open", async (req, res) => {
  const parsed = BankOpenBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const player = await getPlayer(parsed.data.playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }
  if (player.hasBankAccount) { res.json(fail("لديك حساب بنكي بالفعل!")); return; }
  if (player.cash < BANK_OPEN_FEE) { res.json(fail(`تحتاج ${BANK_OPEN_FEE}$ لفتح حساب بنكي`)); return; }

  const password = req.body.password?.trim();
  if (!password || password.length < 3) { res.json(fail("يجب أن تحدد باسورد للبنك (أقل 3 أحرف)")); return; }

  await db.update(playersTable)
    .set({ cash: player.cash - BANK_OPEN_FEE, hasBankAccount: true, bankPassword: password, lastActiveAt: new Date() })
    .where(eq(playersTable.id, player.id));

  await logEvent("bank", `${player.username} فتح حساباً بنكياً!`, player.id);

  const updated = await getPlayer(player.id);
  res.json(ok(`تم فتح حسابك البنكي! دفعت ${BANK_OPEN_FEE}$ رسوم فتح`, await buildPlayerResponse(updated!)));
});

// POST /game/bank/deposit
gameRouter.post("/bank/deposit", async (req, res) => {
  const parsed = BankDepositBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const { playerId, amount } = parsed.data;
  if (amount <= 0) { res.json(fail("المبلغ يجب أن يكون أكبر من صفر")); return; }

  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }
  if (!player.hasBankAccount) { res.json(fail("يجب فتح حساب بنكي أولاً (رسوم 50$)")); return; }

  const penaltyMsg = checkLoanPenalty(player);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  // Update activity
  await db.update(playersTable).set({ lastActiveAt: new Date() }).where(eq(playersTable.id, playerId));

  const total = amount + BANK_TAX;
  if (player.cash < total) { res.json(fail(`ليس لديك ما يكفي (المبلغ + ضريبة ${BANK_TAX}$)`)); return; }

  const newBalance = player.bankBalance + amount;
  if (newBalance > BANK_MAX) { res.json(fail(`الحد الأقصى للبنك ${BANK_MAX}$`)); return; }

  await db.update(playersTable)
    .set({ cash: player.cash - total, bankBalance: newBalance })
    .where(eq(playersTable.id, playerId));

  const isProtected = !!(player.protectionUntil && new Date(player.protectionUntil) > new Date());
  await logEvent("bank", `${player.username} أودع ${isProtected ? "🔒" : amount + "$"} في البنك`, playerId);

  const updated = await getPlayer(playerId);
  res.json(ok(`أودعت ${amount}$ في البنك (ضريبة ${BANK_TAX}$)`, await buildPlayerResponse(updated!)));
});

// POST /game/bank/withdraw
gameRouter.post("/bank/withdraw", async (req, res) => {
  const parsed = BankWithdrawBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const { playerId, amount } = parsed.data;
  if (amount <= 0) { res.json(fail("المبلغ يجب أن يكون أكبر من صفر")); return; }

  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }
  if (!player.hasBankAccount) { res.json(fail("يجب فتح حساب بنكي أولاً (رسوم 50$)")); return; }

  // Withdraw is always allowed even with loan penalty

  if (player.bankBalance < amount) { res.json(fail("رصيد البنك غير كافٍ")); return; }
  if (player.cash < BANK_TAX) { res.json(fail(`ليس لديك ${BANK_TAX}$ لدفع ضريبة السحب`)); return; }

  await db.update(playersTable)
    .set({ cash: player.cash - BANK_TAX + amount, bankBalance: player.bankBalance - amount })
    .where(eq(playersTable.id, playerId));

  const isProtected = !!(player.protectionUntil && new Date(player.protectionUntil) > new Date());
  await logEvent("bank", `${player.username} سحب ${isProtected ? "🔒" : amount + "$"} من البنك`, playerId);

  const updated = await getPlayer(playerId);
  res.json(ok(`سحبت ${amount}$ من البنك (ضريبة ${BANK_TAX}$)`, await buildPlayerResponse(updated!)));
});

// POST /game/trade
gameRouter.post("/trade", async (req, res) => {
  const parsed = TradeBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const { playerId, amount } = parsed.data;
  if (amount < 10) { res.json(fail("الحد الأدنى للتداول 10$")); return; }

  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(player);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  if (player.cash < amount) { res.json(fail("ليس لديك هذا المبلغ")); return; }

  const won = Math.random() < 0.5;
  const newCash = won ? player.cash + amount : player.cash - amount;

  await db.update(playersTable).set({ cash: newCash }).where(eq(playersTable.id, playerId));

  const msg = won
    ? `${player.username} تداول ${amount}$ وربح ${amount}$ !`
    : `${player.username} تداول ${amount}$ وخسر كل شيء`;

  await logEvent("trade", msg, playerId);

  const updated = await getPlayer(playerId);
  res.json(ok(won ? `تداول ناجح! ربحت ${amount}$` : `تداول فاشل! خسرت ${amount}$`, await buildPlayerResponse(updated!), { won }));
});

// POST /game/invest/buy
gameRouter.post("/invest/buy", async (req, res) => {
  const parsed = BuyInvestmentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const { playerId, assetKey, quantity } = parsed.data;
  if (quantity < 1) { res.json(fail("الكمية يجب أن تكون 1 على الأقل")); return; }

  await ensureMarketSeeded();

  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(player);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  const market = await db
    .select()
    .from(marketPricesTable)
    .where(eq(marketPricesTable.assetKey, assetKey))
    .then((r) => r[0] ?? null);
  if (!market) { res.json(fail("أصل غير موجود")); return; }

  const totalCost = market.currentPrice * quantity;
  if (player.cash < totalCost) { res.json(fail("ليس لديك ما يكفي من المال")); return; }

  // Update or insert player investment
  const existing = await db
    .select()
    .from(playerInvestmentsTable)
    .where(and(eq(playerInvestmentsTable.playerId, playerId), eq(playerInvestmentsTable.assetKey, assetKey)))
    .then((r) => r[0] ?? null);

  if (existing) {
    const newQty = existing.quantity + quantity;
    const newAvg = (existing.avgBuyPrice * existing.quantity + market.currentPrice * quantity) / newQty;
    await db.update(playerInvestmentsTable)
      .set({ quantity: newQty, avgBuyPrice: newAvg, updatedAt: new Date() })
      .where(eq(playerInvestmentsTable.id, existing.id));
  } else {
    await db.insert(playerInvestmentsTable).values({
      playerId,
      assetKey,
      quantity,
      avgBuyPrice: market.currentPrice,
    });
  }

  // Price increase on buy
  const priceIncrease = market.currentPrice * 0.02 * quantity;
  await db.update(marketPricesTable)
    .set({ currentPrice: market.currentPrice + priceIncrease, updatedAt: new Date() })
    .where(eq(marketPricesTable.assetKey, assetKey));

  await db.update(playersTable).set({ cash: player.cash - totalCost }).where(eq(playersTable.id, playerId));

  const isProtectedBuy = !!(player.protectionUntil && new Date(player.protectionUntil) > new Date());
  await logEvent("invest", `${player.username} اشترى ${quantity}x ${market.name} بـ ${isProtectedBuy ? "🔒" : totalCost + "$"}`, playerId);

  const updated = await getPlayer(playerId);
  res.json(ok(`اشتريت ${quantity}x ${market.name} بـ ${totalCost}$`, await buildPlayerResponse(updated!)));
});

// POST /game/invest/sell
gameRouter.post("/invest/sell", async (req, res) => {
  const parsed = SellInvestmentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const { playerId, assetKey, quantity } = parsed.data;
  if (quantity < 1) { res.json(fail("الكمية يجب أن تكون 1 على الأقل")); return; }

  await ensureMarketSeeded();

  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(player);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  const market = await db
    .select()
    .from(marketPricesTable)
    .where(eq(marketPricesTable.assetKey, assetKey))
    .then((r) => r[0] ?? null);
  if (!market) { res.json(fail("أصل غير موجود")); return; }

  const existing = await db
    .select()
    .from(playerInvestmentsTable)
    .where(and(eq(playerInvestmentsTable.playerId, playerId), eq(playerInvestmentsTable.assetKey, assetKey)))
    .then((r) => r[0] ?? null);

  if (!existing || existing.quantity < quantity) {
    res.json(fail("لا تملك هذه الكمية")); return;
  }

  const totalGain = market.currentPrice * quantity;
  const newQty = existing.quantity - quantity;

  await db.update(playerInvestmentsTable)
    .set({ quantity: newQty, updatedAt: new Date() })
    .where(eq(playerInvestmentsTable.id, existing.id));

  // Price drops on sell
  const priceDecrease = market.currentPrice * 0.02 * quantity;
  const newPrice = Math.max(market.basePrice * 0.3, market.currentPrice - priceDecrease);
  await db.update(marketPricesTable)
    .set({ currentPrice: newPrice, updatedAt: new Date() })
    .where(eq(marketPricesTable.assetKey, assetKey));

  await db.update(playersTable).set({ cash: player.cash + totalGain }).where(eq(playersTable.id, playerId));

  const isProtectedSell = !!(player.protectionUntil && new Date(player.protectionUntil) > new Date());
  await logEvent("invest", `${player.username} باع ${quantity}x ${market.name} بـ ${isProtectedSell ? "🔒" : totalGain + "$"}`, playerId);

  const updated = await getPlayer(playerId);
  res.json(ok(`بعت ${quantity}x ${market.name} بـ ${totalGain}$`, await buildPlayerResponse(updated!)));
});

// POST /game/buy-hacker
gameRouter.post("/buy-hacker", async (req, res) => {
  const parsed = BuyHackerBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const player = await getPlayer(parsed.data.playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(player);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  const alreadyHacker = player.hackerUntil && new Date(player.hackerUntil) > new Date();
  if (alreadyHacker) { res.json(fail("لديك الهكر بالفعل، انتظر حتى ينتهي")); return; }
  if (player.cash < HACKER_COST) { res.json(fail(`تحتاج ${HACKER_COST}$ لشراء الهكر`)); return; }

  const hackerUntil = new Date();
  hackerUntil.setDate(hackerUntil.getDate() + HACKER_DAYS);

  await db.update(playersTable)
    .set({ cash: player.cash - HACKER_COST, hasHacker: true, hackerUntil })
    .where(eq(playersTable.id, player.id));

  await logEvent("upgrade", `${player.username} اشترى الهكر لمدة ${HACKER_DAYS} أيام!`, player.id);

  const updated = await getPlayer(player.id);
  res.json(ok(`اشتريت الهكر لمدة ${HACKER_DAYS} أيام! تملك 3 سرقات يومياً`, await buildPlayerResponse(updated!)));
});

// POST /game/buy-protection
gameRouter.post("/buy-protection", async (req, res) => {
  const parsed = BuyProtectionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const player = await getPlayer(parsed.data.playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(player);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  if (player.protectionUntil && new Date(player.protectionUntil) > new Date()) {
    res.json(fail("لديك حماية نشطة بالفعل")); return;
  }
  if (player.cash < PROTECTION_COST) { res.json(fail(`تحتاج ${PROTECTION_COST}$ للحماية`)); return; }

  const until = new Date();
  until.setDate(until.getDate() + PROTECTION_DAYS);

  await db.update(playersTable)
    .set({ cash: player.cash - PROTECTION_COST, protectionUntil: until })
    .where(eq(playersTable.id, player.id));

  await logEvent("upgrade", `${player.username} اشترى الحماية لمدة ${PROTECTION_DAYS} أيام`, player.id);

  const updated = await getPlayer(player.id);
  res.json(ok(`اشتريت الحماية لمدة ${PROTECTION_DAYS} أيام!`, await buildPlayerResponse(updated!)));
});

// POST /game/salary
gameRouter.post("/salary", async (req, res) => {
  const parsed = ClaimSalaryBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json(fail("Invalid input")); return; }

  const player = await getPlayer(parsed.data.playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }

  const now = new Date();
  if (player.lastSalaryAt && isSameDay(player.lastSalaryAt, now)) {
    res.json(fail("لقد استلمت راتبك اليوم بالفعل")); return;
  }

  const level = getLevelFromXP(player.xp);
  const job = getJobForLevel(level);

  if (job.salary === 0) {
    res.json(fail("أنت عاطل، لا يوجد راتب لك")); return;
  }

  await db.update(playersTable)
    .set({ cash: player.cash + job.salary, lastSalaryAt: now })
    .where(eq(playersTable.id, player.id));

  await logEvent("salary", `${player.username} استلم راتبه اليومي ${job.salary}$ كـ${job.name}`, player.id);

  const updated = await getPlayer(player.id);
  res.json(ok(`استلمت راتبك اليومي ${job.salary}$ كـ${job.name}!`, await buildPlayerResponse(updated!)));
});

// ── Hacker super steal ────────────────────────────────────────────────────────

// POST /game/hacker/super-steal
// Hacker super steal: steals 25% of target cash, usable once per day
// Hacker gets: 2 normal steals + 1 super steal = 3 total
// Normal steals (1st & 2nd): STEAL_AMOUNT
// Super steal (3rd): 25% of target cash

gameRouter.post("/hacker/super-steal", async (req, res) => {
  const { attackerId, targetId } = req.body;
  if (!attackerId || !targetId) { res.status(400).json(fail("بيانات غير صحيحة")); return; }
  if (attackerId === targetId) { res.json(fail("لا يمكنك سرقة نفسك")); return; }

  const attacker = await getPlayer(attackerId);
  const target   = await getPlayer(targetId);
  if (!attacker || !target) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(attacker);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  const hackerActive = !!(attacker.hackerUntil && new Date(attacker.hackerUntil) > new Date());
  if (!hackerActive) { res.json(fail("ليس لديك هكر! اشتره من قسم الترقيات")); return; }

  await resetStealsIfNewDay(attacker);

  // Hacker gets 2 normal + 1 super = 3 total steals
  const maxSteals = 3;
  if (attacker.stealsUsedToday >= maxSteals) {
    res.json(fail("لقد استنفذت سرقاتك اليوم"));
    return;
  }

  // Super steal must be the 3rd steal
  if (attacker.stealsUsedToday < 2) {
    res.json(fail(`ليست جاهزة للسرقة الخارقة! اسرق مرة أولى (${attacker.stealsUsedToday}/2)`));
    return;
  }

  // Check protection
  if (target.protectionUntil && new Date(target.protectionUntil) > new Date()) {
    await db.update(playersTable).set({ cash: attacker.cash - STEAL_AMOUNT, lastActiveAt: new Date() }).where(eq(playersTable.id, attackerId));
    await db.update(playersTable).set({ cash: target.cash + STEAL_AMOUNT }).where(eq(playersTable.id, targetId));
    await logEvent("protection", `${attacker.username} حاول سرقة خارقة ${target.username} لكن الحماية نجحت! خسر ${STEAL_AMOUNT}$`, attackerId);
    const updated = await getPlayer(attackerId);
    res.json(ok(`${target.username} محمي! دفعت ${STEAL_AMOUNT}$ كعقوبة`, await buildPlayerResponse(updated!)));
    return;
  }

  const stolenAmount = Math.floor(target.cash * 0.25);
  if (target.cash < stolenAmount || stolenAmount < 1) {
    res.json(fail("الضحية ليس لديها ما يكفي من المال")); return;
  }

  const newXP = attacker.xp + STEAL_XP;
  const newLevel = getLevelFromXP(newXP);

  await db.update(playersTable)
    .set({
      cash: attacker.cash + stolenAmount,
      xp: newXP,
      level: newLevel,
      stealsUsedToday: attacker.stealsUsedToday + 1,
      lastStealResetAt: attacker.lastStealResetAt ?? new Date(),
      lastActiveAt: new Date(),
    })
    .where(eq(playersTable.id, attackerId));

  await db.update(playersTable)
    .set({ cash: target.cash - stolenAmount, lastStolenBy: attackerId })
    .where(eq(playersTable.id, targetId));

  const updated = await getPlayer(attackerId);
  res.json(ok(`🚀 سرقة خارقة! سرقت ${stolenAmount}$ (25%) من ${target.username} بنجاح! +${STEAL_XP} XP`, await buildPlayerResponse(updated!)));
});

// ── Hacker bank hack ────────────────────────────────────────────────────────

// POST /game/hacker/bank-hint
// Get AI hint for bank password
// Hacker can see target's password hint for stealing from bank

gameRouter.post("/hacker/bank-hint", async (req, res) => {
  const { attackerId, targetId } = req.body;
  if (!attackerId || !targetId) { res.status(400).json(fail("بيانات غير صحيحة")); return; }

  const attacker = await getPlayer(attackerId);
  const target   = await getPlayer(targetId);
  if (!attacker || !target) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(attacker);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  const hackerActive = !!(attacker.hackerUntil && new Date(attacker.hackerUntil) > new Date());
  if (!hackerActive) { res.json(fail("ليس لديك هكر!")); return; }
  if (!target.hasBankAccount) { res.json(fail("هذا اللاعب ليس لديه حساب بنكي")); return; }

  const hint = generatePasswordHint(target.bankPassword);
  res.json({ success: true, hint, message: `تلميح من الذكاء الاصطناعي: ${hint}` });
});

// POST /game/hacker/bank-hack
// Hacker steals from target's bank account by guessing password
// If guess is correct, steals 50% of bank balance

gameRouter.post("/hacker/bank-hack", async (req, res) => {
  const { attackerId, targetId, guessPassword } = req.body;
  if (!attackerId || !targetId || !guessPassword) { res.status(400).json(fail("بيانات غير صحيحة")); return; }

  const attacker = await getPlayer(attackerId);
  const target   = await getPlayer(targetId);
  if (!attacker || !target) { res.json(fail("لاعب غير موجود")); return; }

  const penaltyMsg = checkLoanPenalty(attacker);
  if (penaltyMsg) { res.json(fail(penaltyMsg)); return; }

  const hackerActive = !!(attacker.hackerUntil && new Date(attacker.hackerUntil) > new Date());
  if (!hackerActive) { res.json(fail("ليس لديك هكر!")); return; }
  if (!target.hasBankAccount) { res.json(fail("هذا اللاعب ليس لديه حساب بنكي")); return; }
  if (target.bankBalance <= 0) { res.json(fail("حساب الضحية البنكي فارغ")); return; }

  // Check if password is correct
  if (guessPassword !== target.bankPassword) {
    res.json(fail(`باسورد خاطئ! المفتاحون: طول ${target.bankPassword.length} أحرف`));
    return;
  }

  // Success! Steal 50% of bank balance
  const stolenAmount = Math.floor(target.bankBalance * 0.5);
  const newBankBalance = target.bankBalance - stolenAmount;

  await db.update(playersTable)
    .set({ cash: attacker.cash + stolenAmount, lastActiveAt: new Date() })
    .where(eq(playersTable.id, attackerId));

  await db.update(playersTable)
    .set({ bankBalance: newBankBalance })
    .where(eq(playersTable.id, targetId));

  const updated = await getPlayer(attackerId);
  res.json(ok(`💀 تم اختراق البنك! سرقت ${stolenAmount}$ (50%) من حساب ${target.username}`, await buildPlayerResponse(updated!)));
});

// ── More password hints ───────────────────────────────────────────────────────

function generatePasswordHint(password: string): string {
  const hints = [
    `كلمة المرور تبدأ بحرف: "${password[0]}"`,
    `طول كلمة المرور: ${password.length} أحرف`,
    `آخر حرف في كلمة المرور: "${password[password.length - 1]}"`,
    `الحرف الأول والآخر يتشابهان: ${password[0] === password[password.length - 1] ? "نعم" : "لا"}`,
    `كلمة المرور تحتوي على رقم: ${/\d/.test(password) ? "نعم" : "لا"}`,
    `عدد الأحرف الكبيرة: ${(password.match(/[A-Z]/g) || []).length}`,
    `الحرف الثاني: "${password[1] || "—"}"`,
    `كلمة المرور تحتوي على حرف مكرر: ${password.length !== new Set(password).size ? "نعم" : "لا"}`,
    `نصف طول الكلمة: ${Math.floor(password.length / 2)} حرف`,
  ];
  return hints[Math.floor(Math.random() * hints.length)];
}

// ── Loan system ───────────────────────────────────────────────────────────────

// POST /game/bank/loan
// Take a loan from the bank (max 1000)
// If not repaid within 2 days, penalty kicks in

gameRouter.post("/bank/loan", async (req, res) => {
  const { playerId, amount } = req.body;
  if (!playerId || !amount || amount <= 0 || amount > LOAN_MAX) {
    res.status(400).json(fail("بيانات غير صحيحة — القرض بين 1 و 1000"));
    return;
  }
  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }
  if (!player.hasBankAccount) { res.json(fail("يجب فتح حساب بنكي أولاً")); return; }
  if (!player.loanRepaid) { res.json(fail("لديك قرض غير مسدد! سدده أولاً")); return; }

  const loanAmount = Math.floor(amount);
  const newBankBalance = player.bankBalance + loanAmount;
  if (newBankBalance > BANK_MAX) { res.json(fail(`الحد الأقصى للبنك ${BANK_MAX}$`)); return; }

  await db.update(playersTable)
    .set({ bankBalance: newBankBalance, loanAmount: loanAmount, loanTakenAt: new Date(), loanRepaid: false, lastActiveAt: new Date() })
    .where(eq(playersTable.id, playerId));

  await logEvent("bank", `${player.username} أخذ قرضاً بقيمة ${loanAmount}$`, playerId);
  const updated = await getPlayer(playerId);
  res.json(ok(`تم إعطاؤك قرضاً بقيمة ${loanAmount}$! سدده خلال ${LOAN_DAYS_UNTIL_PENALTY} يوم`, await buildPlayerResponse(updated!)));
});

// POST /game/bank/repay-loan
// Repay loan (loan amount + 25% interest)

gameRouter.post("/bank/repay-loan", async (req, res) => {
  const { playerId } = req.body;
  if (!playerId) { res.status(400).json(fail("بيانات غير صحيحة")); return; }
  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }
  if (player.loanRepaid) { res.json(fail("لا يوجد قرض مستحق")); return; }

  const repayment = Math.floor(player.loanAmount * 1.25);
  if (player.cash < repayment) { res.json(fail(`تحتاج ${repayment}$ لتسديد القرض (القرض + 25% ربح)`)); return; }

  await db.update(playersTable)
    .set({ cash: player.cash - repayment, loanAmount: 0, loanRepaid: true, loanTakenAt: null, lastActiveAt: new Date() })
    .where(eq(playersTable.id, playerId));

  await logEvent("bank", `${player.username} سدد قرضاً بقيمة ${repayment}$`, playerId);
  const updated = await getPlayer(playerId);
  res.json(ok(`سددت القرض بقيمة ${repayment}$ (القرض + 25% ربح). أصبحت حراً!`, await buildPlayerResponse(updated!)));
});

// POST /game/bank/change-password
// Change bank password for 100$

gameRouter.post("/bank/change-password", async (req, res) => {
  const { playerId, newPassword } = req.body;
  if (!playerId || !newPassword || newPassword.trim().length < 3) {
    res.status(400).json(fail("بيانات غير صحيحة — الباسورد أقل 3 أحرف"));
    return;
  }
  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }
  if (!player.hasBankAccount) { res.json(fail("يجب فتح حساب بنكي أولاً")); return; }
  if (player.cash < LOAN_CHANGE_PASSWORD_COST) {
    res.json(fail(`تحتاج ${LOAN_CHANGE_PASSWORD_COST}$ لتغيير الباسورد`));
    return;
  }

  await db.update(playersTable)
    .set({ bankPassword: newPassword.trim(), cash: player.cash - LOAN_CHANGE_PASSWORD_COST, lastActiveAt: new Date() })
    .where(eq(playersTable.id, playerId));

  const updated = await getPlayer(playerId);
  res.json(ok(`تم تغيير باسورد البنك! دفعت ${LOAN_CHANGE_PASSWORD_COST}$`, await buildPlayerResponse(updated!)));
});

// POST /game/transfer
// Send money to another player

gameRouter.post("/transfer", async (req, res) => {
  const { fromPlayerId, toPlayerId, amount } = req.body;
  const senderId = fromPlayerId;
  const receiverId = toPlayerId;
  if (!senderId || !receiverId || !amount || amount <= 0) {
    res.status(400).json(fail("بيانات غير صحيحة"));
    return;
  }
  if (senderId === receiverId) { res.json(fail("لا يمكنك تحويل المال لنفسك")); return; }

  const sender = await getPlayer(senderId);
  const receiver = await getPlayer(receiverId);
  if (!sender || !receiver) { res.json(fail("أحد اللاعبين غير موجود")); return; }
  if (sender.cash < amount) { res.json(fail("ليس لديك ما يكفي من المال")); return; }

  await db.update(playersTable).set({ cash: sender.cash - amount, lastActiveAt: new Date() }).where(eq(playersTable.id, senderId));
  await db.update(playersTable).set({ cash: receiver.cash + amount }).where(eq(playersTable.id, receiverId));

  await logEvent("transfer", `${sender.username} حول ${amount}$ لـ${receiver.username}`, senderId);
  const updated = await getPlayer(senderId);
  res.json(ok(`تم تحويل ${amount}$ لـ${receiver.username} بنجاح!`, await buildPlayerResponse(updated!)));
});

// POST /players/update-profile
// Update player name and image

gameRouter.post("/update-profile", async (req, res) => {
  const { playerId, username, imageUrl } = req.body;
  if (!playerId) { res.status(400).json(fail("بيانات غير صحيحة")); return; }

  const player = await getPlayer(playerId);
  if (!player) { res.json(fail("لاعب غير موجود")); return; }

  const updates: Record<string, any> = { lastActiveAt: new Date() };
  if (username && username.trim().length >= 2) {
    const existing = await db.select().from(playersTable).where(eq(playersTable.username, username.trim())).then(r => r[0] ?? null);
    if (existing && existing.id !== playerId) {
      res.json(fail("اسم المستخدم محجوز"));
      return;
    }
    updates.username = username.trim();
  }
  if (imageUrl !== undefined) {
    updates.imageUrl = imageUrl.trim() || null;
  }

  await db.update(playersTable).set(updates).where(eq(playersTable.id, playerId));

  const updated = await getPlayer(playerId);
  res.json(ok("تم تحديث البروفايل!", await buildPlayerResponse(updated!)));
});

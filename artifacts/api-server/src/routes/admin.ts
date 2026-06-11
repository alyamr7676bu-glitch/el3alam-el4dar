import { Router } from "express";
import { db } from "@workspace/db";
import {
  playersTable,
  playerInvestmentsTable,
  marketPricesTable,
  gameEventsTable,
  privateMessagesTable,
  chatMessagesTable,
  competitionsTable,
  pendingPlayersTable,
  gangMembersTable,
  gangsTable,
} from "@workspace/db";
import { eq, desc, asc, sql, and } from "drizzle-orm";
import {
  AdminLoginBody,
  AdminGiveMoneyBody,
  AdminSetPriceBody,
  AdminResetPlayerBody,
  AdminSetXpBody,
  AdminReplyPrivateChatBody,
  AdminBroadcastBody,
  AdminCreateCompetitionBody,
  AdminEndCompetitionBody,
  AdminDeleteCompetitionBody,
  AdminAddMarketItemBody,
  AdminRemoveMarketItemBody,
} from "@workspace/api-zod";
import { getLevelFromXP, getJobForLevel } from "../lib/gameLogic.js";

export const adminRouter = Router();

const ADMIN_CODE = process.env.ADMIN_CODE ?? "0459457463465";

function verifyCode(code: string, res: any): boolean {
  if (code !== ADMIN_CODE) {
    res.status(403).json({ success: false, message: "كود المشرف غير صحيح" });
    return false;
  }
  return true;
}

// POST /admin/login
adminRouter.post("/login", async (req, res) => {
  const parsed = AdminLoginBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (parsed.data.code !== ADMIN_CODE) {
    res.json({ success: false, message: "كود خاطئ، حاول مرة أخرى" });
    return;
  }
  res.json({ success: true, message: "مرحباً بك أيها المشرف" });
});

// POST /admin/give-money
adminRouter.post("/give-money", async (req, res) => {
  const parsed = AdminGiveMoneyBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { playerId, amount } = parsed.data;
  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }
  const newCash = Math.max(0, player.cash + amount);
  await db.update(playersTable).set({ cash: newCash }).where(eq(playersTable.id, playerId));
  const desc = amount >= 0
    ? `📢 المشرف أعطى ${player.username} مبلغ ${amount}$`
    : `📢 المشرف سحب ${Math.abs(amount)}$ من ${player.username}`;
  await db.insert(gameEventsTable).values({ type: "admin", description: desc, relatedPlayerId: playerId });
  const msg = amount >= 0
    ? `تم إعطاء ${player.username} مبلغ ${amount}$`
    : `تم سحب ${Math.abs(amount)}$ من ${player.username}`;
  res.json({ success: true, message: msg });
});

// POST /admin/give-asset — give a market item directly to a player
adminRouter.post("/give-asset", async (req, res) => {
  const { code, playerId, assetKey, quantity } = req.body;
  if (!verifyCode(code, res)) return;
  if (!playerId || !assetKey || !quantity || quantity < 1) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }

  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }

  const market = await db.select().from(marketPricesTable).where(eq(marketPricesTable.assetKey, assetKey)).then(r => r[0] ?? null);
  if (!market) { res.json({ success: false, message: "أصل غير موجود في السوق" }); return; }

  // Update or insert player investment
  const existing = await db
    .select()
    .from(playerInvestmentsTable)
    .where(and(eq(playerInvestmentsTable.playerId, playerId), eq(playerInvestmentsTable.assetKey, assetKey)))
    .then(r => r[0] ?? null);

  if (existing) {
    const newQty = existing.quantity + quantity;
    await db.update(playerInvestmentsTable)
      .set({ quantity: newQty, updatedAt: new Date() })
      .where(eq(playerInvestmentsTable.id, existing.id));
  } else {
    await db.insert(playerInvestmentsTable).values({
      playerId,
      assetKey,
      quantity,
      avgBuyPrice: market.currentPrice,
    });
  }

  await db.insert(gameEventsTable).values({ type: "admin", description: `📢 المشرف أعطى ${player.username} ${quantity}x ${market.emoji} ${market.name}`, relatedPlayerId: playerId });
  res.json({ success: true, message: `تم إعطاء ${player.username} ${quantity}x ${market.emoji} ${market.name}` });
});

// POST /admin/set-price
adminRouter.post("/set-price", async (req, res) => {
  const parsed = AdminSetPriceBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { assetKey, price } = parsed.data;
  if (price <= 0) { res.json({ success: false, message: "السعر يجب أن يكون أكبر من صفر" }); return; }
  const market = await db.select().from(marketPricesTable).where(eq(marketPricesTable.assetKey, assetKey)).then(r => r[0] ?? null);
  if (!market) { res.json({ success: false, message: "أصل غير موجود" }); return; }
  await db.update(marketPricesTable).set({ currentPrice: price, updatedAt: new Date() }).where(eq(marketPricesTable.assetKey, assetKey));
  await db.insert(gameEventsTable).values({ type: "admin", description: `📢 المشرف غيّر سعر ${market.name} إلى ${price}$` });
  res.json({ success: true, message: `تم تعيين سعر ${market.name} إلى ${price}$` });
});

// POST /admin/market/add
adminRouter.post("/market/add", async (req, res) => {
  const parsed = AdminAddMarketItemBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { key, name, emoji, price } = parsed.data;
  if (price <= 0) { res.json({ success: false, message: "السعر يجب أن يكون أكبر من صفر" }); return; }
  const existing = await db.select().from(marketPricesTable).where(eq(marketPricesTable.assetKey, key)).then(r => r[0] ?? null);
  if (existing) { res.json({ success: false, message: "المفتاح موجود بالفعل، استخدم مفتاحاً مختلفاً" }); return; }
  await db.insert(marketPricesTable).values({ assetKey: key, name, emoji, basePrice: price, currentPrice: price });
  await db.insert(gameEventsTable).values({ type: "admin", description: `📢 المشرف أضاف ${emoji} ${name} للسوق بسعر ${price}$` });
  await db.insert(chatMessagesTable).values({ playerId: 0, username: "📢 المشرف", message: `🆕 أُضيف ${emoji} ${name} للسوق بسعر ${price}$` });
  res.json({ success: true, message: `تمت إضافة ${emoji} ${name} بسعر ${price}$` });
});

// POST /admin/market/remove
adminRouter.post("/market/remove", async (req, res) => {
  const parsed = AdminRemoveMarketItemBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { assetKey } = parsed.data;
  const item = await db.select().from(marketPricesTable).where(eq(marketPricesTable.assetKey, assetKey)).then(r => r[0] ?? null);
  if (!item) { res.json({ success: false, message: "الأصل غير موجود" }); return; }
  await db.delete(marketPricesTable).where(eq(marketPricesTable.assetKey, assetKey));
  await db.insert(gameEventsTable).values({ type: "admin", description: `📢 المشرف حذف ${item.emoji} ${item.name} من السوق` });
  res.json({ success: true, message: `تم حذف ${item.emoji} ${item.name} من السوق` });
});

// POST /admin/reset-player
adminRouter.post("/reset-player", async (req, res) => {
  const parsed = AdminResetPlayerBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { playerId } = parsed.data;
  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }
  await db.update(playersTable).set({ cash: 100, bankBalance: 0, xp: 0, level: 1, hasHacker: false, hackerUntil: null, protectionUntil: null, stealsUsedToday: 0, lastSalaryAt: null, lastStolenBy: null }).where(eq(playersTable.id, playerId));
  await db.insert(gameEventsTable).values({ type: "admin", description: `📢 المشرف أعاد تعيين ${player.username}`, relatedPlayerId: playerId });
  res.json({ success: true, message: `تم إعادة تعيين ${player.username}` });
});

// POST /admin/set-xp
adminRouter.post("/set-xp", async (req, res) => {
  const parsed = AdminSetXpBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { playerId, xp } = parsed.data;
  if (xp < 0) { res.json({ success: false, message: "XP يجب أن يكون 0 أو أكثر" }); return; }
  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }
  const level = getLevelFromXP(xp);
  const job = getJobForLevel(level);
  await db.update(playersTable).set({ xp, level }).where(eq(playersTable.id, playerId));
  await db.insert(gameEventsTable).values({ type: "admin", description: `📢 المشرف عدّل XP ${player.username} إلى ${xp} (مستوى ${level})`, relatedPlayerId: playerId });
  res.json({ success: true, message: `تم تعيين XP إلى ${xp} — مستوى ${level} (${job.name})` });
});

// ── Private Chat ──────────────────────────────────────────────────────────────

// GET /admin/private-chats — list all players who have sent messages
adminRouter.get("/private-chats", async (req, res) => {
  if (!verifyCode(req.query.code as string, res)) return;

  const msgs = await db
    .select()
    .from(privateMessagesTable)
    .orderBy(desc(privateMessagesTable.createdAt));

  // Group by playerId
  const map = new Map<number, { playerId: number; username: string; unread: number; lastMessage: string; lastAt: string }>();
  for (const m of msgs) {
    if (!map.has(m.playerId)) {
      map.set(m.playerId, {
        playerId: m.playerId,
        username: m.username,
        unread: 0,
        lastMessage: m.message,
        lastAt: m.createdAt.toISOString(),
      });
    }
    const entry = map.get(m.playerId)!;
    // Count unread FROM player (not from admin)
    if (!m.fromAdmin && !m.read) {
      entry.unread++;
    }
  }

  res.json([...map.values()]);
});

// GET /admin/private-chats/conversation?code=X&playerId=Y — full conversation
adminRouter.get("/private-chats/conversation", async (req, res) => {
  if (!verifyCode(req.query.code as string, res)) return;
  const playerId = parseInt(req.query.playerId as string);
  if (!playerId) { res.status(400).json({ error: "playerId مطلوب" }); return; }

  const msgs = await db
    .select()
    .from(privateMessagesTable)
    .where(eq(privateMessagesTable.playerId, playerId))
    .orderBy(asc(privateMessagesTable.createdAt));

  // Mark player messages as read
  await db.update(privateMessagesTable)
    .set({ read: true })
    .where(eq(privateMessagesTable.playerId, playerId));

  res.json(msgs.map((m) => ({
    id: m.id, playerId: m.playerId, username: m.username,
    message: m.message, fromAdmin: m.fromAdmin, read: m.read,
    createdAt: m.createdAt.toISOString(),
  })));
});

// POST /admin/private-chats/reply
adminRouter.post("/private-chats/reply", async (req, res) => {
  const parsed = AdminReplyPrivateChatBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { playerId, message } = parsed.data;
  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }
  const [msg] = await db.insert(privateMessagesTable)
    .values({ playerId, username: "المشرف", message: message.trim(), fromAdmin: true, read: false })
    .returning();
  res.json({ id: msg.id, playerId: msg.playerId, username: msg.username, message: msg.message, fromAdmin: msg.fromAdmin, read: msg.read, createdAt: msg.createdAt.toISOString() });
});

// ── General Chat Broadcast ────────────────────────────────────────────────────

// POST /admin/chat/broadcast
adminRouter.post("/chat/broadcast", async (req, res) => {
  const parsed = AdminBroadcastBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const trimmed = parsed.data.message.trim();
  const audioUrl = parsed.data.audioUrl?.trim();
  if (!trimmed && !audioUrl) { res.status(400).json({ success: false, message: "الرسالة فارغة" }); return; }
  const [msg] = await db.insert(chatMessagesTable)
    .values({ playerId: 0, username: "📢 المشرف", message: trimmed || "", audioUrl: audioUrl || null })
    .returning();
  res.json({ id: msg.id, playerId: msg.playerId, username: msg.username, message: msg.message, audioUrl: msg.audioUrl, createdAt: msg.createdAt.toISOString() });
});

// ── Competitions ──────────────────────────────────────────────────────────────

function serializeComp(c: typeof competitionsTable.$inferSelect) {
  return {
    id: c.id, title: c.title, description: c.description, prize: c.prize,
    status: c.status, winnerId: c.winnerId ?? null, winnerUsername: c.winnerUsername ?? null,
    createdAt: c.createdAt.toISOString(), endedAt: c.endedAt?.toISOString() ?? null,
  };
}

// GET /admin/competitions
adminRouter.get("/competitions", async (req, res) => {
  if (!verifyCode(req.query.code as string, res)) return;
  const rows = await db.select().from(competitionsTable).orderBy(desc(competitionsTable.createdAt));
  res.json(rows.map(serializeComp));
});

// POST /admin/competitions/create
adminRouter.post("/competitions/create", async (req, res) => {
  const parsed = AdminCreateCompetitionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { title, description, prize } = parsed.data;
  const [comp] = await db.insert(competitionsTable).values({ title, description, prize, status: "active" }).returning();
  await db.insert(gameEventsTable).values({ type: "competition", description: `🏆 مسابقة جديدة: ${title} — الجائزة ${prize}$` });
  // Also announce in general chat
  await db.insert(chatMessagesTable).values({ playerId: 0, username: "📢 المشرف", message: `🏆 مسابقة جديدة: "${title}"\n${description}\n💰 الجائزة: ${prize}$` });
  res.json(serializeComp(comp));
});

// POST /admin/competitions/end
adminRouter.post("/competitions/end", async (req, res) => {
  const parsed = AdminEndCompetitionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { competitionId, winnerId } = parsed.data;
  const comp = await db.select().from(competitionsTable).where(eq(competitionsTable.id, competitionId)).then(r => r[0] ?? null);
  if (!comp) { res.json({ success: false, message: "مسابقة غير موجودة" }); return; }
  if (comp.status !== "active") { res.json({ success: false, message: "المسابقة منتهية بالفعل" }); return; }
  const winner = await db.select().from(playersTable).where(eq(playersTable.id, winnerId)).then(r => r[0] ?? null);
  if (!winner) { res.json({ success: false, message: "الفائز غير موجود" }); return; }
  // Give prize
  await db.update(playersTable).set({ cash: winner.cash + comp.prize }).where(eq(playersTable.id, winnerId));
  // End competition
  await db.update(competitionsTable).set({ status: "ended", winnerId, winnerUsername: winner.username, endedAt: new Date() }).where(eq(competitionsTable.id, competitionId));
  await db.insert(gameEventsTable).values({ type: "competition", description: `🏆 ${winner.username} فاز بمسابقة "${comp.title}" وحصل على ${comp.prize}$` });
  await db.insert(chatMessagesTable).values({ playerId: 0, username: "📢 المشرف", message: `🎉 مبروك ${winner.username}! فاز بمسابقة "${comp.title}" وحصل على ${comp.prize}$` });
  res.json({ success: true, message: `مبروك ${winner.username}! حصل على ${comp.prize}$` });
});

// POST /admin/competitions/delete
adminRouter.post("/competitions/delete", async (req, res) => {
  const parsed = AdminDeleteCompetitionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  if (!verifyCode(parsed.data.code, res)) return;
  const { competitionId } = parsed.data;
  await db.delete(competitionsTable).where(eq(competitionsTable.id, competitionId));
  res.json({ success: true, message: "تم حذف المسابقة" });
});

// POST /admin/delete-player
// Fully delete a player account
adminRouter.post("/delete-player", async (req, res) => {
  const { code, playerId } = req.body;
  if (!verifyCode(code, res)) return;
  if (!playerId) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }

  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }

  // Delete related records
  await db.delete(playerInvestmentsTable).where(eq(playerInvestmentsTable.playerId, playerId));
  await db.delete(privateMessagesTable).where(eq(privateMessagesTable.playerId, playerId));
  await db.delete(chatMessagesTable).where(eq(chatMessagesTable.playerId, playerId));
  await db.delete(playersTable).where(eq(playersTable.id, playerId));

  res.json({ success: true, message: `تم حذف حساب ${player.username} نهائياً` });
});

// POST /admin/delete-chat-message
adminRouter.post("/delete-chat-message", async (req, res) => {
  const { code, messageId } = req.body;
  if (!verifyCode(code, res)) return;
  if (!messageId) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  const msg = await db.select().from(chatMessagesTable).where(eq(chatMessagesTable.id, messageId)).then(r => r[0] ?? null);
  if (!msg) { res.json({ success: false, message: "الرسالة غير موجودة" }); return; }
  await db.delete(chatMessagesTable).where(eq(chatMessagesTable.id, messageId));
  res.json({ success: true, message: "تم حذف الرسالة" });
});

// ── Pending Player Approvals ──────────────────────────────────────────────────

// GET /admin/pending-players
adminRouter.get("/pending-players", async (req, res) => {
  if (!verifyCode(req.query.code as string, res)) return;
  const rows = await db.select().from(pendingPlayersTable).orderBy(asc(pendingPlayersTable.requestedAt));
  res.json(rows.map(r => ({ id: r.id, username: r.username, requestedAt: r.requestedAt.toISOString() })));
});

// POST /admin/approve-player
adminRouter.post("/approve-player", async (req, res) => {
  const { code, pendingId } = req.body;
  if (!verifyCode(code, res)) return;
  if (!pendingId) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }

  const pending = await db.select().from(pendingPlayersTable).where(eq(pendingPlayersTable.id, pendingId)).then(r => r[0] ?? null);
  if (!pending) { res.json({ success: false, message: "الطلب غير موجود" }); return; }

  // Check no duplicate username
  const exists = await db.select().from(playersTable).where(eq(playersTable.username, pending.username)).then(r => r[0] ?? null);
  if (exists) {
    await db.delete(pendingPlayersTable).where(eq(pendingPlayersTable.id, pendingId));
    res.json({ success: false, message: "اسم المستخدم محجوز بالفعل — تم حذف الطلب" }); return;
  }

  const [player] = await db.insert(playersTable).values({ username: pending.username, password: pending.password, cash: 100, bankBalance: 0 }).returning();
  await db.insert(gameEventsTable).values({ type: "join", description: `${pending.username} انضم للعبة بعد موافقة المشرف`, relatedPlayerId: player.id });
  await db.delete(pendingPlayersTable).where(eq(pendingPlayersTable.id, pendingId));

  res.json({ success: true, message: `تمت الموافقة على ${pending.username}! يمكنه تسجيل الدخول الآن.` });
});

// POST /admin/reject-player
adminRouter.post("/reject-player", async (req, res) => {
  const { code, pendingId } = req.body;
  if (!verifyCode(code, res)) return;
  if (!pendingId) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }
  const pending = await db.select().from(pendingPlayersTable).where(eq(pendingPlayersTable.id, pendingId)).then(r => r[0] ?? null);
  if (!pending) { res.json({ success: false, message: "الطلب غير موجود" }); return; }
  await db.delete(pendingPlayersTable).where(eq(pendingPlayersTable.id, pendingId));
  res.json({ success: true, message: `تم رفض طلب ${pending.username}` });
});

// GET /admin/players-full — player list with real balances (bypasses protection mask)
adminRouter.get("/players-full", async (req, res) => {
  if (!verifyCode(req.query.code as string, res)) return;
  const players = await db.select().from(playersTable).orderBy(desc(playersTable.xp));

  const result = await Promise.all(players.map(async p => {
    const gangMember = p.gangId ? await db.select().from(gangMembersTable).where(eq(gangMembersTable.playerId, p.id)).then(r => r[0] ?? null) : null;
    const gang = p.gangId ? await db.select().from(gangsTable).where(eq(gangsTable.id, p.gangId)).then(r => r[0] ?? null) : null;
    const isOnline = !!(p.lastActiveAt && new Date().getTime() - new Date(p.lastActiveAt).getTime() < 3 * 60 * 1000);
    return {
      id: p.id,
      username: p.username,
      cash: p.cash,
      bankBalance: p.bankBalance,
      xp: p.xp,
      level: p.level,
      job: p.level,
      hasHacker: !!(p.hackerUntil && new Date(p.hackerUntil) > new Date()),
      protectionUntil: p.protectionUntil?.toISOString() ?? null,
      hasBankAccount: p.hasBankAccount,
      bankPassword: p.bankPassword,
      loanAmount: p.loanAmount,
      loanRepaid: p.loanRepaid,
      gangId: p.gangId ?? null,
      gangName: gang?.name ?? null,
      gangType: gang?.type ?? null,
      isOnline,
      lastActiveAt: p.lastActiveAt?.toISOString() ?? null,
    };
  }));
  res.json(result);
});

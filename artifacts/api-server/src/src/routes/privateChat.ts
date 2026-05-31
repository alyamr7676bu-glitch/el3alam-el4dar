import { Router } from "express";
import { db } from "@workspace/db";
import { privateMessagesTable, playersTable } from "@workspace/db";
import { eq, desc, asc } from "drizzle-orm";
import { SendChatMessageBody } from "@workspace/api-zod";

export const privateChatRouter = Router();

function serializeMsg(m: typeof privateMessagesTable.$inferSelect) {
  return {
    id: m.id,
    playerId: m.playerId,
    username: m.username,
    message: m.message,
    fromAdmin: m.fromAdmin,
    read: m.read,
    createdAt: m.createdAt.toISOString(),
  };
}

// GET /game/private-chat?playerId=X — player gets their own chat
privateChatRouter.get("/", async (req, res) => {
  const playerId = parseInt(req.query.playerId as string);
  if (!playerId || isNaN(playerId)) { res.status(400).json({ error: "playerId مطلوب" }); return; }

  const msgs = await db
    .select()
    .from(privateMessagesTable)
    .where(eq(privateMessagesTable.playerId, playerId))
    .orderBy(asc(privateMessagesTable.createdAt))
    .limit(100);

  // Mark admin messages as read
  await db
    .update(privateMessagesTable)
    .set({ read: true })
    .where(eq(privateMessagesTable.playerId, playerId));

  res.json(msgs.map(serializeMsg));
});

// POST /game/private-chat/send — player sends to admin
privateChatRouter.post("/send", async (req, res) => {
  const parsed = SendChatMessageBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "بيانات غير صحيحة" }); return; }

  const { playerId, message } = parsed.data;

  const player = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.id, playerId))
    .then((r) => r[0] ?? null);

  if (!player) { res.status(404).json({ error: "لاعب غير موجود" }); return; }

  const trimmed = message.trim().slice(0, 500);
  if (!trimmed) { res.status(400).json({ error: "الرسالة فارغة" }); return; }

  const [msg] = await db
    .insert(privateMessagesTable)
    .values({ playerId, username: player.username, message: trimmed, fromAdmin: false, read: false })
    .returning();

  res.json(serializeMsg(msg));
});

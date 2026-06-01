import { Router } from "express";
import { db } from "@workspace/db";
import { chatMessagesTable, playersTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { SendChatMessageBody } from "@workspace/api-zod";

export const chatRouter = Router();

// GET /game/chat — last 60 messages
chatRouter.get("/", async (_req, res) => {
  const messages = await db
    .select()
    .from(chatMessagesTable)
    .orderBy(desc(chatMessagesTable.createdAt))
    .limit(60);

  res.json(messages.reverse().map((m) => ({
    id: m.id,
    playerId: m.playerId,
    username: m.username,
    message: m.message,
    imageUrl: m.imageUrl,
    audioUrl: m.audioUrl,
    createdAt: m.createdAt.toISOString(),
  })));
});

// POST /game/chat/send
chatRouter.post("/send", async (req, res) => {
  const parsed = SendChatMessageBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "بيانات غير صحيحة" }); return; }

  const { playerId, message } = parsed.data;

  const player = await db
    .select()
    .from(playersTable)
    .where(eq(playersTable.id, playerId))
    .then((r) => r[0] ?? null);

  if (!player) { res.status(404).json({ error: "لاعب غير موجود" }); return; }

  const trimmed = message.trim().slice(0, 200);
  const imageUrl = req.body.imageUrl?.trim();
  const audioUrl = req.body.audioUrl?.trim();
  if (!trimmed && !imageUrl && !audioUrl) { res.status(400).json({ error: "الرسالة فارغة" }); return; }

  const [msg] = await db
    .insert(chatMessagesTable)
    .values({ playerId, username: player.username, message: trimmed || "", imageUrl: imageUrl || null, audioUrl: audioUrl || null })
    .returning();

  res.json({
    id: msg.id,
    playerId: msg.playerId,
    username: msg.username,
    message: msg.message,
    imageUrl: msg.imageUrl,
    audioUrl: msg.audioUrl,
    createdAt: msg.createdAt.toISOString(),
  });
});

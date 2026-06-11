import { Router } from "express";
import { eq, and, ne } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  playersTable,
  gangsTable,
  gangMembersTable,
  gangInvitesTable,
  privateMessagesTable,
} from "@workspace/db";

export const gangsRouter = Router();

const GANG_CREATE_COST = 3000;

function getLevelFromXP(xp: number): number {
  return Math.floor(xp / 500) + 1;
}

async function getGangWithLevel(gangId: number) {
  const gang = await db.select().from(gangsTable).where(eq(gangsTable.id, gangId)).then(r => r[0] ?? null);
  if (!gang) return null;
  const level = getLevelFromXP(gang.xp);
  return { ...gang, level };
}

// GET /game/gangs - list all gangs
gangsRouter.get("/", async (_req, res) => {
  const gangs = await db.select().from(gangsTable);
  const result = await Promise.all(gangs.map(async g => {
    const members = await db.select().from(gangMembersTable).where(eq(gangMembersTable.gangId, g.id));
    return {
      id: g.id,
      name: g.name,
      type: g.type,
      xp: g.xp,
      level: getLevelFromXP(g.xp),
      memberCount: members.length,
      imageUrl: g.imageUrl ?? null,
      createdAt: g.createdAt.toISOString(),
    };
  }));
  res.json(result);
});

// GET /game/gangs/:gangId - gang info + members
gangsRouter.get("/:gangId", async (req, res) => {
  const gangId = Number(req.params.gangId);
  const gang = await db.select().from(gangsTable).where(eq(gangsTable.id, gangId)).then(r => r[0] ?? null);
  if (!gang) { res.status(404).json({ success: false, message: "العصابة/التحالف غير موجود" }); return; }

  const members = await db.select().from(gangMembersTable).where(eq(gangMembersTable.gangId, gangId));
  const memberProfiles = await Promise.all(members.map(async m => {
    const p = await db.select().from(playersTable).where(eq(playersTable.id, m.playerId)).then(r => r[0]);
    return { playerId: m.playerId, username: p?.username ?? "مجهول", role: m.role, joinedAt: m.joinedAt.toISOString() };
  }));

  res.json({
    id: gang.id,
    name: gang.name,
    type: gang.type,
    xp: gang.xp,
    level: getLevelFromXP(gang.xp),
    creatorId: gang.creatorId,
    imageUrl: gang.imageUrl ?? null,
    members: memberProfiles,
    createdAt: gang.createdAt.toISOString(),
  });
});

// POST /game/gangs/create
gangsRouter.post("/create", async (req, res) => {
  const { playerId, name, type } = req.body;
  if (!playerId || !name?.trim() || !["gang", "alliance"].includes(type)) {
    res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return;
  }

  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }
  if (player.gangId) { res.json({ success: false, message: "أنت بالفعل في عصابة/تحالف" }); return; }
  if (player.cash < GANG_CREATE_COST) { res.json({ success: false, message: `تحتاج ${GANG_CREATE_COST}$ لإنشاء عصابة/تحالف` }); return; }

  const existing = await db.select().from(gangsTable).where(eq(gangsTable.name, name.trim())).then(r => r[0] ?? null);
  if (existing) { res.json({ success: false, message: "هذا الاسم محجوز" }); return; }

  const [gang] = await db.insert(gangsTable).values({
    name: name.trim(),
    type,
    creatorId: playerId,
    xp: 0,
  }).returning();

  await db.insert(gangMembersTable).values({ gangId: gang.id, playerId, role: "leader" });
  await db.update(playersTable).set({ cash: player.cash - GANG_CREATE_COST, gangId: gang.id }).where(eq(playersTable.id, playerId));

  res.json({ success: true, message: `تم إنشاء ${type === "gang" ? "العصابة" : "التحالف"} "${name.trim()}" بنجاح!`, gangId: gang.id });
});

// POST /game/gangs/invite
gangsRouter.post("/invite", async (req, res) => {
  const { inviterId, targetPlayerId } = req.body;
  if (!inviterId || !targetPlayerId) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }

  const inviter = await db.select().from(playersTable).where(eq(playersTable.id, inviterId)).then(r => r[0] ?? null);
  if (!inviter || !inviter.gangId) { res.json({ success: false, message: "أنت لست في عصابة/تحالف" }); return; }

  const target = await db.select().from(playersTable).where(eq(playersTable.id, targetPlayerId)).then(r => r[0] ?? null);
  if (!target) { res.json({ success: false, message: "لاعب غير موجود" }); return; }
  if (target.gangId) { res.json({ success: false, message: "هذا اللاعب بالفعل في عصابة/تحالف" }); return; }

  // Check no pending invite already
  const pending = await db.select().from(gangInvitesTable)
    .where(and(eq(gangInvitesTable.gangId, inviter.gangId), eq(gangInvitesTable.playerId, targetPlayerId), eq(gangInvitesTable.status, "pending")))
    .then(r => r[0] ?? null);
  if (pending) { res.json({ success: false, message: "هناك دعوة معلقة بالفعل لهذا اللاعب" }); return; }

  const gang = await db.select().from(gangsTable).where(eq(gangsTable.id, inviter.gangId!)).then(r => r[0] ?? null);
  if (!gang) { res.json({ success: false, message: "العصابة غير موجودة" }); return; }

  await db.insert(gangInvitesTable).values({ gangId: inviter.gangId!, playerId: targetPlayerId, invitedBy: inviterId, status: "pending" });

  // Send private message notification to target
  const typeLabel = gang.type === "gang" ? "عصابة" : "تحالف";
  await db.insert(privateMessagesTable).values({
    playerId: targetPlayerId,
    username: "🎯 دعوة",
    message: `تم دعوتك لـ${typeLabel} "${gang.name}" بواسطة ${inviter.username}. اذهب لصفحة العصابات للرد.`,
    fromAdmin: true,
    read: false,
  });

  res.json({ success: true, message: `تم إرسال الدعوة لـ${target.username}` });
});

// POST /game/gangs/respond-invite
gangsRouter.post("/respond-invite", async (req, res) => {
  const { playerId, inviteId, accept } = req.body;
  if (!playerId || !inviteId || accept === undefined) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }

  const invite = await db.select().from(gangInvitesTable)
    .where(and(eq(gangInvitesTable.id, inviteId), eq(gangInvitesTable.playerId, playerId), eq(gangInvitesTable.status, "pending")))
    .then(r => r[0] ?? null);
  if (!invite) { res.json({ success: false, message: "الدعوة غير موجودة أو منتهية الصلاحية" }); return; }

  if (!accept) {
    await db.update(gangInvitesTable).set({ status: "rejected" }).where(eq(gangInvitesTable.id, inviteId));
    res.json({ success: true, message: "رفضت الدعوة" }); return;
  }

  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player) { res.json({ success: false, message: "لاعب غير موجود" }); return; }
  if (player.gangId) { res.json({ success: false, message: "أنت بالفعل في عصابة/تحالف" }); return; }

  await db.update(gangInvitesTable).set({ status: "accepted" }).where(eq(gangInvitesTable.id, inviteId));
  await db.insert(gangMembersTable).values({ gangId: invite.gangId, playerId, role: "member" });
  await db.update(playersTable).set({ gangId: invite.gangId }).where(eq(playersTable.id, playerId));

  const gang = await db.select().from(gangsTable).where(eq(gangsTable.id, invite.gangId)).then(r => r[0]);
  res.json({ success: true, message: `انضممت لـ"${gang?.name}"!` });
});

// POST /game/gangs/leave
gangsRouter.post("/leave", async (req, res) => {
  const { playerId } = req.body;
  if (!playerId) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }

  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player || !player.gangId) { res.json({ success: false, message: "أنت لست في عصابة/تحالف" }); return; }

  const gang = await db.select().from(gangsTable).where(eq(gangsTable.id, player.gangId)).then(r => r[0] ?? null);
  if (!gang) { res.json({ success: false, message: "العصابة غير موجودة" }); return; }

  await db.delete(gangMembersTable).where(and(eq(gangMembersTable.gangId, player.gangId), eq(gangMembersTable.playerId, playerId)));
  await db.update(playersTable).set({ gangId: null }).where(eq(playersTable.id, playerId));

  // If creator leaves and no members left, dissolve the gang
  const remaining = await db.select().from(gangMembersTable).where(eq(gangMembersTable.gangId, gang.id));
  if (remaining.length === 0) {
    await db.delete(gangsTable).where(eq(gangsTable.id, gang.id));
  } else if (gang.creatorId === playerId) {
    // Pass leadership to first remaining member
    await db.update(gangMembersTable).set({ role: "leader" }).where(eq(gangMembersTable.id, remaining[0].id));
    await db.update(gangsTable).set({ creatorId: remaining[0].playerId }).where(eq(gangsTable.id, gang.id));
  }

  res.json({ success: true, message: `غادرت "${gang.name}"` });
});

// POST /game/gangs/update-image
gangsRouter.post("/update-image", async (req, res) => {
  const { playerId, imageUrl } = req.body;
  if (!playerId) { res.status(400).json({ success: false, message: "بيانات غير صحيحة" }); return; }

  const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
  if (!player || !player.gangId) { res.json({ success: false, message: "أنت لست في عصابة/تحالف" }); return; }

  const member = await db.select().from(gangMembersTable)
    .where(and(eq(gangMembersTable.gangId, player.gangId), eq(gangMembersTable.playerId, playerId)))
    .then(r => r[0] ?? null);
  if (!member || member.role !== "leader") { res.json({ success: false, message: "فقط القائد يمكنه تعديل صورة العصابة" }); return; }

  await db.update(gangsTable).set({ imageUrl: imageUrl?.trim() || null }).where(eq(gangsTable.id, player.gangId));
  res.json({ success: true, message: "تم تحديث صورة العصابة!" });
});

// GET /game/gangs/invites/:playerId - pending invites for a player
gangsRouter.get("/invites/:playerId", async (req, res) => {
  const playerId = Number(req.params.playerId);
  const invites = await db.select().from(gangInvitesTable)
    .where(and(eq(gangInvitesTable.playerId, playerId), eq(gangInvitesTable.status, "pending")));

  const result = await Promise.all(invites.map(async inv => {
    const gang = await db.select().from(gangsTable).where(eq(gangsTable.id, inv.gangId)).then(r => r[0]);
    const inviter = await db.select().from(playersTable).where(eq(playersTable.id, inv.invitedBy)).then(r => r[0]);
    return {
      inviteId: inv.id,
      gangId: inv.gangId,
      gangName: gang?.name ?? "؟",
      gangType: gang?.type ?? "gang",
      invitedBy: inviter?.username ?? "؟",
      createdAt: inv.createdAt.toISOString(),
    };
  }));

  res.json(result);
});

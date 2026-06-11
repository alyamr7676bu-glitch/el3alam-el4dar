import { pgTable, serial, text, integer, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const gangTypeEnum = pgEnum("gang_type", ["gang", "alliance"]);
export const gangInviteStatusEnum = pgEnum("gang_invite_status", ["pending", "accepted", "rejected"]);

export const gangsTable = pgTable("gangs", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  type: gangTypeEnum("type").notNull(),
  creatorId: integer("creator_id").notNull(),
  xp: integer("xp").notNull().default(0),
  level: integer("level").notNull().default(1),
  imageUrl: text("image_url"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const gangMembersTable = pgTable("gang_members", {
  id: serial("id").primaryKey(),
  gangId: integer("gang_id").notNull(),
  playerId: integer("player_id").notNull(),
  role: text("role").notNull().default("member"),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

export const gangInvitesTable = pgTable("gang_invites", {
  id: serial("id").primaryKey(),
  gangId: integer("gang_id").notNull(),
  playerId: integer("player_id").notNull(),
  invitedBy: integer("invited_by").notNull(),
  status: gangInviteStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertGangSchema = createInsertSchema(gangsTable).omit({ id: true, createdAt: true });
export type InsertGang = z.infer<typeof insertGangSchema>;
export type Gang = typeof gangsTable.$inferSelect;
export type GangMember = typeof gangMembersTable.$inferSelect;
export type GangInvite = typeof gangInvitesTable.$inferSelect;

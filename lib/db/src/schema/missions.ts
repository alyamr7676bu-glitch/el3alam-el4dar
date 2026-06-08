import { pgTable, serial, text, integer, boolean, timestamp, real } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

// Mission templates (all possible missions)
export const missionTemplatesTable = pgTable("mission_templates", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(), // "daily" | "weekly"
  title: text("title").notNull(),
  description: text("description").notNull(),
  requirementType: text("requirement_type").notNull(), // steal_success, court_success, trade_win, trade_any, comp_participate, comp_win, online_hours
  requirementCount: integer("requirement_count").notNull().default(1),
  reward: real("reward").notNull(),
  rewardType: text("reward_type").notNull().default("cash"), // "cash" | "gift" (XP)
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Each player's assigned missions for the current day/week
export const playerMissionsTable = pgTable("player_missions", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  templateId: integer("template_id").notNull(),
  progress: integer("progress").notNull().default(0),
  completed: boolean("completed").notNull().default(false),
  claimed: boolean("claimed").notNull().default(false),
  periodStart: timestamp("period_start").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type MissionTemplate = typeof missionTemplatesTable.$inferSelect;
export type PlayerMission = typeof playerMissionsTable.$inferSelect;

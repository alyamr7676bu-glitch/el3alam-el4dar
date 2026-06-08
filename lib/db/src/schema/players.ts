import { pgTable, serial, text, real, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const playersTable = pgTable("players", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password"),
  cash: real("cash").notNull().default(100),
  bankBalance: real("bank_balance").notNull().default(0),
  bankPassword: text("bank_password").notNull().default("1234"),
  xp: integer("xp").notNull().default(0),
  level: integer("level").notNull().default(1),
  hasHacker: boolean("has_hacker").notNull().default(false),
  hackerUntil: timestamp("hacker_until"),
  protectionUntil: timestamp("protection_until"),
  stealsUsedToday: integer("steals_used_today").notNull().default(0),
  lastStealResetAt: timestamp("last_steal_reset_at"),
  lastSalaryAt: timestamp("last_salary_at"),
  lastStolenBy: integer("last_stolen_by"),
  hasBankAccount: boolean("has_bank_account").notNull().default(false),
  lastActiveAt: timestamp("last_active_at"),
  hackerSuperStealsUsed: integer("hacker_super_steals_used").notNull().default(0),
  imageUrl: text("image_url"),
  loanAmount: real("loan_amount").notNull().default(0),
  loanTakenAt: timestamp("loan_taken_at"),
  loanRepaid: boolean("loan_repaid").notNull().default(true),
  gangId: integer("gang_id"),
  onlineMinutesThisWeek: integer("online_minutes_this_week").notNull().default(0),
  lastOnlineWeekStart: timestamp("last_online_week_start"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertPlayerSchema = createInsertSchema(playersTable).omit({ id: true, createdAt: true });
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;
export type Player = typeof playersTable.$inferSelect;

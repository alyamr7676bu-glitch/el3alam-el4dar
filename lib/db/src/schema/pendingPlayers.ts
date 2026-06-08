import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const pendingPlayersTable = pgTable("pending_players", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  requestedAt: timestamp("requested_at").notNull().defaultNow(),
});

export type PendingPlayer = typeof pendingPlayersTable.$inferSelect;

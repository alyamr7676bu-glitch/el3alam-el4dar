import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const privateMessagesTable = pgTable("private_messages", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  username: text("username").notNull(),
  message: text("message").notNull(),
  fromAdmin: boolean("from_admin").notNull().default(false),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertPrivateMessageSchema = createInsertSchema(privateMessagesTable).omit({ id: true, createdAt: true });
export type InsertPrivateMessage = z.infer<typeof insertPrivateMessageSchema>;
export type PrivateMessage = typeof privateMessagesTable.$inferSelect;

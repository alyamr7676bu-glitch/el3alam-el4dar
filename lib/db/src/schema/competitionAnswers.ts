import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const competitionAnswersTable = pgTable("competition_answers", {
  id: serial("id").primaryKey(),
  competitionId: integer("competition_id").notNull(),
  playerId: integer("player_id").notNull(),
  playerUsername: text("player_username").notNull(),
  answer: text("answer").notNull(),
  submittedAt: timestamp("submitted_at").notNull().defaultNow(),
  isWinner: boolean("is_winner").notNull().default(false),
});

export const insertCompetitionAnswerSchema = createInsertSchema(competitionAnswersTable).omit({ id: true, submittedAt: true });
export type InsertCompetitionAnswer = z.infer<typeof insertCompetitionAnswerSchema>;
export type CompetitionAnswer = typeof competitionAnswersTable.$inferSelect;

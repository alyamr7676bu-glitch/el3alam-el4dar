import { pgTable, serial, integer, text, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const playerInvestmentsTable = pgTable("player_investments", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  assetKey: text("asset_key").notNull(),
  quantity: integer("quantity").notNull().default(0),
  avgBuyPrice: real("avg_buy_price").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertPlayerInvestmentSchema = createInsertSchema(playerInvestmentsTable).omit({ id: true });
export type InsertPlayerInvestment = z.infer<typeof insertPlayerInvestmentSchema>;
export type PlayerInvestment = typeof playerInvestmentsTable.$inferSelect;

export const marketPricesTable = pgTable("market_prices", {
  id: serial("id").primaryKey(),
  assetKey: text("asset_key").notNull().unique(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull(),
  basePrice: real("base_price").notNull(),
  currentPrice: real("current_price").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertMarketPriceSchema = createInsertSchema(marketPricesTable).omit({ id: true });
export type InsertMarketPrice = z.infer<typeof insertMarketPriceSchema>;
export type MarketPrice = typeof marketPricesTable.$inferSelect;

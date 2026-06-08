import { Router } from "express";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { marketPricesTable, gameEventsTable, chatMessagesTable } from "@workspace/db";
import { MARKET_ASSETS } from "../lib/gameLogic.js";
import { logger } from "../lib/logger.js";

export const marketRouter = Router();

async function ensureMarketSeeded() {
  const existing = await db.select().from(marketPricesTable);
  if (existing.length === 0) {
    await db.insert(marketPricesTable).values(
      MARKET_ASSETS.map((a) => ({
        assetKey: a.key,
        name: a.name,
        emoji: a.emoji,
        basePrice: a.basePrice,
        currentPrice: a.basePrice,
      }))
    );
  }
}

const HALF_HOUR_MS = 30 * 60 * 1000;
const MIN_PRICE = 100;

async function fluctuatePrices() {
  try {
    const items = await db.select().from(marketPricesTable);
    if (items.length === 0) return;

    const changes: string[] = [];

    for (const item of items) {
      const up = Math.random() < 0.5;
      const factor = up ? 1.25 : 0.75;
      const newPrice = Math.max(MIN_PRICE, Math.round(item.currentPrice * factor));

      if (newPrice !== Math.round(item.currentPrice)) {
        await db
          .update(marketPricesTable)
          .set({ currentPrice: newPrice, updatedAt: new Date() })
          .where(eq(marketPricesTable.assetKey, item.assetKey));
        const arrow = up ? "📈" : "📉";
        changes.push(`${item.emoji} ${item.name}: ${Math.round(item.currentPrice)}$ ${arrow} ${newPrice}$`);
      }
    }

    if (changes.length > 0) {
      const msg = `⏰ تقلّبات السوق التلقائية:\n${changes.join("\n")}`;
      await db.insert(gameEventsTable).values({ type: "market", description: msg });
      await db.insert(chatMessagesTable).values({ playerId: 0, username: "📢 المشرف", message: msg });
      logger.info("Auto price fluctuation applied");
    }
  } catch (err) {
    logger.error({ err }, "Price fluctuation error");
  }
}

setInterval(fluctuatePrices, HALF_HOUR_MS);
logger.info({ interval: "30min" }, "Market price fluctuation timer started");

// GET /game/market
marketRouter.get("/", async (_req, res) => {
  await ensureMarketSeeded();
  const items = await db.select().from(marketPricesTable);
  res.json(
    items.map((i) => ({
      key: i.assetKey,
      name: i.name,
      emoji: i.emoji,
      currentPrice: i.currentPrice,
      basePrice: i.basePrice,
    }))
  );
});

export { ensureMarketSeeded };

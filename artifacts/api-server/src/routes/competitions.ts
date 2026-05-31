import { Router } from "express";
import { db } from "@workspace/db";
import { competitionsTable } from "@workspace/db";
import { desc } from "drizzle-orm";

export const competitionsRouter = Router();

function serialize(c: typeof competitionsTable.$inferSelect) {
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    prize: c.prize,
    status: c.status,
    winnerId: c.winnerId ?? null,
    winnerUsername: c.winnerUsername ?? null,
    createdAt: c.createdAt.toISOString(),
    endedAt: c.endedAt?.toISOString() ?? null,
  };
}

// GET /game/competitions
competitionsRouter.get("/", async (_req, res) => {
  const rows = await db
    .select()
    .from(competitionsTable)
    .orderBy(desc(competitionsTable.createdAt))
    .limit(20);
  res.json(rows.map(serialize));
});

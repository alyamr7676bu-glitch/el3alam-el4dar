import { Router } from "express";
import { db } from "@workspace/db";
import { gameEventsTable } from "@workspace/db";
import { desc } from "drizzle-orm";

export const eventsRouter = Router();

// GET /game/events
eventsRouter.get("/", async (_req, res) => {
  const events = await db
    .select()
    .from(gameEventsTable)
    .orderBy(desc(gameEventsTable.createdAt))
    .limit(50);

  res.json(
    events.map((e) => ({
      id: e.id,
      type: e.type,
      description: e.description,
      createdAt: e.createdAt.toISOString(),
    }))
  );
});

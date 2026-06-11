import { Router, type IRouter } from "express";
import healthRouter from "./health";
import { playersRouter } from "./players";
import { gameRouter } from "./game";
import { marketRouter } from "./market";
import { eventsRouter } from "./events";
import { adminRouter } from "./admin";
import { chatRouter } from "./chat";
import { privateChatRouter } from "./privateChat";
import { competitionsRouter } from "./competitions";
import { gangsRouter } from "./gangs";
import { missionsRouter, upgradeWeeklyMissions } from "./missions";
import { raceRouter } from "./race";

const router: IRouter = Router();

upgradeWeeklyMissions().catch(() => {});

router.use(healthRouter);
router.use("/players", playersRouter);
router.use("/game/market", marketRouter);
router.use("/game/events", eventsRouter);
router.use("/game/chat", chatRouter);
router.use("/game/private-chat", privateChatRouter);
router.use("/game/competitions", competitionsRouter);
router.use("/game/gangs", gangsRouter);
router.use("/game/missions", missionsRouter);
router.use("/game/race", raceRouter);
router.use("/game", gameRouter);
router.use("/admin", adminRouter);

export default router;

import http from "http";
import { WebSocketServer } from "ws";
import app from "./app";
import { logger } from "./lib/logger";
import { attachRaceWs } from "./routes/race";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = http.createServer(app);

// WebSocket server for race game — path /api/ws/race
const wss = new WebSocketServer({ server, path: "/api/ws/race" });
attachRaceWs(wss);
logger.info("Race WebSocket server attached at /api/ws/race");

server.listen(port, () => {
  logger.info({ port }, "Server listening");
});

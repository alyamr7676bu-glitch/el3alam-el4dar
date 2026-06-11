import { Router } from "express";
import type { WebSocketServer, WebSocket } from "ws";
import { db } from "@workspace/db";
import { playersTable, gameEventsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { incrementMission } from "./missions.js";

export const raceRouter = Router();

export const RACE_ENTRY_FEE = 100;
export const RACE_WINNER_PRIZE = 200;
const RACE_MAX_PLAYERS = 4;
const RACE_COUNTDOWN_MS = 5000;
const RACE_DURATION_MS = 30000; // 30 seconds race

interface RacePlayer {
  playerId: number;
  username: string;
  ws: WebSocket;
  progress: number; // 0-100
  finished: boolean;
  finishTime?: number;
}

interface RaceRoom {
  id: string;
  players: RacePlayer[];
  status: "waiting" | "countdown" | "racing" | "finished";
  startTime?: number;
  countdownTimer?: ReturnType<typeof setTimeout>;
  raceTimer?: ReturnType<typeof setTimeout>;
}

const rooms = new Map<string, RaceRoom>();
let currentRoomId = "room-1";

function getOrCreateRoom(): RaceRoom {
  let room = rooms.get(currentRoomId);
  if (!room || room.status === "finished") {
    room = { id: currentRoomId, players: [], status: "waiting" };
    rooms.set(currentRoomId, room);
  }
  if (room.status !== "waiting" || room.players.length >= RACE_MAX_PLAYERS) {
    const newId = `room-${Date.now()}`;
    currentRoomId = newId;
    room = { id: newId, players: [], status: "waiting" };
    rooms.set(newId, room);
  }
  return room;
}

function broadcast(room: RaceRoom, data: object) {
  const msg = JSON.stringify(data);
  for (const p of room.players) {
    try { p.ws.send(msg); } catch {}
  }
}

function getRoomState(room: RaceRoom) {
  return {
    type: "room_state",
    roomId: room.id,
    status: room.status,
    players: room.players.map(p => ({
      playerId: p.playerId,
      username: p.username,
      progress: p.progress,
      finished: p.finished,
      finishTime: p.finishTime,
    })),
  };
}

function startCountdown(room: RaceRoom) {
  room.status = "countdown";
  broadcast(room, { type: "countdown", seconds: RACE_COUNTDOWN_MS / 1000 });

  room.countdownTimer = setTimeout(() => {
    startRace(room);
  }, RACE_COUNTDOWN_MS);
}

function startRace(room: RaceRoom) {
  room.status = "racing";
  room.startTime = Date.now();
  broadcast(room, { type: "race_start", startTime: room.startTime });

  room.raceTimer = setTimeout(() => {
    endRace(room);
  }, RACE_DURATION_MS);
}

async function endRace(room: RaceRoom) {
  if (room.status === "finished") return;
  room.status = "finished";

  if (room.raceTimer) clearTimeout(room.raceTimer);

  // Sort by finish time (finished first) or progress
  const sorted = [...room.players].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });

  const winner = sorted[0];

  // Give prize to winner
  if (winner) {
    try {
      const p = await db.select().from(playersTable).where(eq(playersTable.id, winner.playerId)).then(r => r[0] ?? null);
      if (p) {
        await db.update(playersTable).set({ cash: p.cash + RACE_WINNER_PRIZE }).where(eq(playersTable.id, winner.playerId));
        await incrementMission(winner.playerId, "race_win");
        await db.insert(gameEventsTable).values({ type: "race", description: `🏁 ${winner.username} فاز في سباق "غدار دريفت" وحصل على ${RACE_WINNER_PRIZE}$!`, relatedPlayerId: winner.playerId });
      }
    } catch {}
  }

  broadcast(room, {
    type: "race_end",
    results: sorted.map((p, i) => ({
      rank: i + 1,
      playerId: p.playerId,
      username: p.username,
      progress: p.progress,
      finished: p.finished,
      prize: i === 0 ? RACE_WINNER_PRIZE : 0,
    })),
    winnerId: winner?.playerId ?? null,
    winnerUsername: winner?.username ?? null,
  });

  // Clean up after 10 seconds
  setTimeout(() => {
    rooms.delete(room.id);
  }, 10000);
}

export function attachRaceWs(wss: WebSocketServer) {
  wss.on("connection", (ws: WebSocket) => {
    let currentRoom: RaceRoom | null = null;
    let currentPlayer: RacePlayer | null = null;

    ws.on("message", async (raw) => {
      let msg: any;
      try { msg = JSON.parse(raw.toString()); } catch { return; }

      if (msg.type === "join") {
        const { playerId } = msg;
        if (!playerId) return;

        // Check player has enough cash
        const player = await db.select().from(playersTable).where(eq(playersTable.id, playerId)).then(r => r[0] ?? null);
        if (!player) {
          ws.send(JSON.stringify({ type: "error", message: "لاعب غير موجود" })); return;
        }
        if (player.cash < RACE_ENTRY_FEE) {
          ws.send(JSON.stringify({ type: "error", message: `تحتاج ${RACE_ENTRY_FEE}$ للانضمام للسباق` })); return;
        }

        // Check loan penalty - block race
        if (!player.loanRepaid && player.loanTakenAt) {
          const days = (Date.now() - new Date(player.loanTakenAt).getTime()) / (1000 * 60 * 60 * 24);
          if (days >= 7) {
            ws.send(JSON.stringify({ type: "error", message: "ممنوع! لديك قرض غير مسدد منذ أسبوع" })); return;
          }
        }

        // Deduct entry fee
        await db.update(playersTable).set({ cash: player.cash - RACE_ENTRY_FEE }).where(eq(playersTable.id, playerId));
        await incrementMission(playerId, "race_join");

        const room = getOrCreateRoom();
        const rp: RacePlayer = { playerId, username: player.username, ws, progress: 0, finished: false };
        room.players.push(rp);
        currentRoom = room;
        currentPlayer = rp;

        ws.send(JSON.stringify({ type: "joined", roomId: room.id, entryFee: RACE_ENTRY_FEE, prize: RACE_WINNER_PRIZE }));
        broadcast(room, getRoomState(room));

        // Start countdown if 2+ players and still waiting
        if (room.players.length >= 2 && room.status === "waiting") {
          startCountdown(room);
        }
      }

      if (msg.type === "progress" && currentRoom && currentPlayer) {
        if (currentRoom.status !== "racing") return;
        const progress = Math.min(100, Math.max(0, Number(msg.progress) || 0));
        currentPlayer.progress = progress;

        if (progress >= 100 && !currentPlayer.finished) {
          currentPlayer.finished = true;
          currentPlayer.finishTime = Date.now() - (currentRoom.startTime ?? 0);
          broadcast(currentRoom, {
            type: "player_finished",
            playerId: currentPlayer.playerId,
            username: currentPlayer.username,
            finishTime: currentPlayer.finishTime,
          });

          // If all players finished, end early
          const allDone = currentRoom.players.every(p => p.finished);
          if (allDone) endRace(currentRoom);
        } else {
          broadcast(currentRoom, {
            type: "progress_update",
            playerId: currentPlayer.playerId,
            progress,
          });
        }
      }

      if (msg.type === "leave" && currentRoom && currentPlayer) {
        currentRoom.players = currentRoom.players.filter(p => p.playerId !== currentPlayer!.playerId);
        broadcast(currentRoom, getRoomState(currentRoom));
        if (currentRoom.players.length === 0 && currentRoom.status === "waiting") {
          rooms.delete(currentRoom.id);
        }
        currentRoom = null;
        currentPlayer = null;
      }
    });

    ws.on("close", () => {
      if (currentRoom && currentPlayer) {
        currentRoom.players = currentRoom.players.filter(p => p.playerId !== currentPlayer!.playerId);
        broadcast(currentRoom, getRoomState(currentRoom));
        if (currentRoom.players.length === 0 && currentRoom.status === "waiting") {
          rooms.delete(currentRoom.id);
        }
      }
    });
  });
}

// GET /game/race/status
raceRouter.get("/status", (_req, res) => {
  const room = rooms.get(currentRoomId);
  res.json({
    roomId: currentRoomId,
    status: room?.status ?? "waiting",
    playerCount: room?.players.length ?? 0,
    entryFee: RACE_ENTRY_FEE,
    prize: RACE_WINNER_PRIZE,
  });
});

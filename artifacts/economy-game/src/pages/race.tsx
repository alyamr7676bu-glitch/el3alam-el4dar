import { useEffect, useRef, useState, useCallback } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useGetPlayer, getGetPlayerQueryKey } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import * as THREE from "three";

const RACE_ENTRY_FEE = 100;
const RACE_PRIZE = 200;

type RaceStatus = "idle" | "waiting" | "countdown" | "racing" | "finished";

interface RaceResult {
  rank: number;
  playerId: number;
  username: string;
  progress: number;
  finished: boolean;
  prize: number;
}

function getWsUrl() {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = window.location.host;
  return `${proto}//${host}/api/ws/race`;
}

export default function RacePage() {
  const { playerId } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: player } = useGetPlayer(playerId!, {
    query: { enabled: !!playerId, queryKey: getGetPlayerQueryKey(playerId!), refetchInterval: 5000 },
  });

  const mountRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const playerCarRef = useRef<THREE.Group | null>(null);
  const otherCarsRef = useRef<Map<number, THREE.Group>>(new Map());
  const animFrameRef = useRef<number>(0);
  const progressRef = useRef(0);
  const statusRef = useRef<RaceStatus>("idle");
  const holdingRef = useRef(false);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<RaceStatus>("idle");
  const [countdown, setCountdown] = useState(5);
  const [roomPlayers, setRoomPlayers] = useState<{ playerId: number; username: string; progress: number }[]>([]);
  const [results, setResults] = useState<RaceResult[]>([]);
  const [myProgress, setMyProgress] = useState(0);
  const [error, setError] = useState("");

  function buildCar(color: number): THREE.Group {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.5, 3),
      new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.3 })
    );
    body.position.y = 0.45;
    body.castShadow = true;
    group.add(body);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.45, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.6 })
    );
    cabin.position.set(0, 0.9, 0.1);
    group.add(cabin);
    const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.25, 12);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const wpos: [number, number, number][] = [[-0.9, 0.3, 1], [0.9, 0.3, 1], [-0.9, 0.3, -1], [0.9, 0.3, -1]];
    for (const [x, y, z] of wpos) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, y, z);
      (w as any).isWheel = true;
      group.add(w);
    }
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xffffaa, emissive: 0xffffaa, emissiveIntensity: 1 });
    for (const x of [-0.5, 0.5]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), lightMat);
      light.position.set(x, 0.5, 1.55);
      group.add(light);
    }
    return group;
  }

  // ── Three.js setup ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!mountRef.current) return;
    const el = mountRef.current;
    const w = el.clientWidth || 400;
    const h = el.clientHeight || 300;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a1a);
    scene.fog = new THREE.Fog(0x0a0a1a, 30, 120);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 200);
    camera.position.set(0, 4, -8);
    camera.lookAt(0, 0, 10);
    cameraRef.current = camera;

    scene.add(new THREE.AmbientLight(0xffffff, 0.4));
    const sun = new THREE.DirectionalLight(0xffd700, 1.2);
    sun.position.set(10, 20, 10);
    sun.castShadow = true;
    scene.add(sun);

    // Road
    const road = new THREE.Mesh(new THREE.PlaneGeometry(8, 300), new THREE.MeshStandardMaterial({ color: 0x1a1a2e }));
    road.rotation.x = -Math.PI / 2;
    road.position.z = 130;
    road.receiveShadow = true;
    scene.add(road);

    // Lane lines
    for (const xi of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 300), new THREE.MeshStandardMaterial({ color: 0xffd700 }));
      line.rotation.x = -Math.PI / 2;
      line.position.set(xi * 2, 0.01, 130);
      scene.add(line);
    }
    for (let z = 0; z < 300; z += 8) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, opacity: 0.6, transparent: true }));
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.01, z);
      scene.add(dash);
    }

    // Pylons
    for (let z = 0; z < 300; z += 15) {
      for (const xi of [-6, 6]) {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 1.2, 8), new THREE.MeshStandardMaterial({ color: xi < 0 ? 0xff4400 : 0xffffff }));
        pylon.position.set(xi, 0.6, z);
        scene.add(pylon);
      }
    }

    // Finish line
    const finish = new THREE.Mesh(new THREE.PlaneGeometry(8, 1), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    finish.rotation.x = -Math.PI / 2;
    finish.position.set(0, 0.02, 260);
    scene.add(finish);

    // Player car
    const car = buildCar(0xff3300);
    scene.add(car);
    playerCarRef.current = car;

    let frame = 0;
    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      frame++;
      const prog = progressRef.current;
      const carZ = (prog / 100) * 250;
      if (playerCarRef.current) {
        playerCarRef.current.position.z = carZ;
        playerCarRef.current.position.x = Math.sin(frame * 0.05) * 0.05;
        playerCarRef.current.children.forEach(c => { if ((c as any).isWheel) c.rotation.x += 0.3; });
      }
      if (cameraRef.current) {
        cameraRef.current.position.z = carZ - 10;
        cameraRef.current.position.y = 4;
        cameraRef.current.lookAt(0, 0, carZ + 15);
      }
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      const w2 = el.clientWidth, h2 = el.clientHeight;
      renderer.setSize(w2, h2);
      camera.aspect = w2 / h2;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, []);

  const carColors = [0x00aaff, 0x00ff88, 0xff00ff, 0xffaa00];
  const colorIdxRef = useRef(0);

  function addOtherCar(pid: number) {
    if (!sceneRef.current || otherCarsRef.current.has(pid)) return;
    const idx = colorIdxRef.current++ % carColors.length;
    const car = buildCar(carColors[idx]);
    const side = otherCarsRef.current.size % 2 === 0 ? 2.2 : -2.2;
    car.position.x = side;
    sceneRef.current.add(car);
    otherCarsRef.current.set(pid, car);
  }

  function removeOtherCar(pid: number) {
    const car = otherCarsRef.current.get(pid);
    if (car && sceneRef.current) {
      sceneRef.current.remove(car);
      otherCarsRef.current.delete(pid);
    }
  }

  // ── WebSocket ────────────────────────────────────────────────────────────────
  const joinRace = useCallback(() => {
    if (!playerId) return;
    if (wsRef.current) wsRef.current.close();

    const ws = new WebSocket(getWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", playerId }));
    };

    ws.onmessage = (e) => {
      let msg: any;
      try { msg = JSON.parse(e.data); } catch { return; }

      if (msg.type === "error") {
        setError(msg.message);
        setStatus("idle"); statusRef.current = "idle";
        ws.close(); return;
      }
      if (msg.type === "joined") {
        setStatus("waiting"); statusRef.current = "waiting";
        setError("");
        qc.invalidateQueries({ queryKey: ["getPlayer", playerId] });
        toast({ title: `انضممت للسباق! دفعت ${msg.entryFee}$` });
      }
      if (msg.type === "room_state") {
        const others = (msg.players as any[]).filter((p: any) => p.playerId !== Number(playerId));
        setRoomPlayers(msg.players);
        for (const p of others) addOtherCar(p.playerId);
      }
      if (msg.type === "countdown") {
        setStatus("countdown"); statusRef.current = "countdown";
        setCountdown(msg.seconds);
        let c = msg.seconds;
        const iv = setInterval(() => { c--; setCountdown(c); if (c <= 0) clearInterval(iv); }, 1000);
      }
      if (msg.type === "race_start") {
        setStatus("racing"); statusRef.current = "racing";
        progressRef.current = 0; setMyProgress(0);
      }
      if (msg.type === "progress_update") {
        const { playerId: pid, progress } = msg;
        if (pid !== Number(playerId)) {
          const car = otherCarsRef.current.get(pid);
          if (car) car.position.z = (progress / 100) * 250;
        }
        setRoomPlayers(prev => prev.map(p => p.playerId === pid ? { ...p, progress } : p));
      }
      if (msg.type === "player_finished") {
        toast({ title: `🏁 ${msg.username} أنهى السباق!` });
      }
      if (msg.type === "race_end") {
        setStatus("finished"); statusRef.current = "finished";
        setResults(msg.results);
        qc.invalidateQueries({ queryKey: ["getPlayer", playerId] });
        if (msg.winnerId === Number(playerId)) {
          toast({ title: `🏆 فزت! حصلت على ${RACE_PRIZE}$` });
        }
      }
    };

    ws.onclose = () => {
      if (statusRef.current !== "finished") {
        setStatus("idle"); statusRef.current = "idle";
      }
    };
  }, [playerId, toast, qc]);

  const startHold = useCallback(() => {
    if (statusRef.current !== "racing") return;
    holdingRef.current = true;
    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    holdIntervalRef.current = setInterval(() => {
      if (!holdingRef.current || statusRef.current !== "racing") {
        if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
        return;
      }
      progressRef.current = Math.min(100, progressRef.current + 1.5);
      setMyProgress(progressRef.current);
      wsRef.current?.send(JSON.stringify({ type: "progress", progress: progressRef.current }));
      if (progressRef.current >= 100 && holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    }, 50);
  }, []);

  const stopHold = useCallback(() => {
    holdingRef.current = false;
    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
  }, []);

  const leaveRace = useCallback(() => {
    wsRef.current?.send(JSON.stringify({ type: "leave" }));
    wsRef.current?.close();
    wsRef.current = null;
    setStatus("idle"); statusRef.current = "idle";
    setRoomPlayers([]); setResults([]);
    progressRef.current = 0; setMyProgress(0);
    otherCarsRef.current.forEach((_, pid) => removeOtherCar(pid));
  }, []);

  const resetRace = useCallback(() => {
    setStatus("idle"); statusRef.current = "idle";
    setResults([]); setRoomPlayers([]);
    progressRef.current = 0; setMyProgress(0);
    setError("");
  }, []);

  const isLoanBlocked = (player as any)?.hasLoanPenalty;
  const cash = (player as any)?.cash ?? 0;

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-primary flex items-center gap-2">🏎️ غدار دريفت</h1>
          <p className="text-muted-foreground text-sm">سباق سيارات ثلاثي الأبعاد — دخول <span className="text-yellow-400 font-bold">{RACE_ENTRY_FEE}$</span> • الجائزة <span className="text-green-400 font-bold">{RACE_PRIZE}$</span></p>
        </div>
        {status !== "idle" && status !== "finished" && (
          <button onClick={leaveRace} className="text-xs text-destructive border border-destructive/40 px-3 py-1.5 rounded-lg hover:bg-destructive/10">
            مغادرة
          </button>
        )}
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/30 text-destructive rounded-xl p-3 text-sm font-bold text-center">{error}</div>
      )}
      {isLoanBlocked && (
        <div className="bg-destructive/10 border border-destructive/30 text-destructive rounded-xl p-3 text-sm font-bold text-center">
          ⛔ لديك قرض غير مسدد منذ أسبوع — السباق ممنوع
        </div>
      )}

      {/* 3D canvas */}
      <div ref={mountRef} className="w-full rounded-2xl overflow-hidden border border-border bg-black" style={{ height: 300 }} />

      {/* Status panels */}
      {status === "idle" && (
        <div className="bg-card border border-border rounded-2xl p-5 text-center space-y-3">
          <div className="text-4xl">🏁</div>
          <p className="font-bold text-lg">انضم للسباق وتنافس مع اللاعبين!</p>
          <p className="text-muted-foreground text-sm">رصيدك الحالي: <span className="text-yellow-400 font-bold">{cash}$</span></p>
          <button
            onClick={joinRace}
            disabled={!playerId || cash < RACE_ENTRY_FEE || !!isLoanBlocked}
            className="bg-primary text-primary-foreground font-bold py-3 px-8 rounded-xl text-lg disabled:opacity-50 hover:opacity-90 transition w-full"
          >
            🚀 انضم للسباق ({RACE_ENTRY_FEE}$)
          </button>
        </div>
      )}

      {status === "waiting" && (
        <div className="bg-card border border-yellow-500/30 rounded-2xl p-5 text-center space-y-3">
          <div className="text-3xl animate-pulse">⏳</div>
          <p className="font-bold text-yellow-400">في انتظار لاعبين آخرين...</p>
          <p className="text-muted-foreground text-sm">السباق يبدأ عند انضمام لاعبين على الأقل</p>
          <div className="flex gap-2 flex-wrap justify-center">
            {roomPlayers.map(p => (
              <span key={p.playerId} className="bg-yellow-500/10 text-yellow-400 border border-yellow-500/30 px-3 py-1 rounded-full text-sm font-bold">
                🚗 {p.username}
              </span>
            ))}
          </div>
        </div>
      )}

      {status === "countdown" && (
        <div className="bg-card border border-primary/30 rounded-2xl p-5 text-center space-y-2">
          <div className="text-6xl font-black text-primary animate-bounce">{countdown}</div>
          <p className="font-bold text-lg">استعد للانطلاق!</p>
        </div>
      )}

      {status === "racing" && (
        <div className="space-y-3">
          <div className="bg-card border border-border rounded-2xl p-4 space-y-2">
            {roomPlayers.map(p => {
              const prog = p.playerId === Number(playerId) ? myProgress : p.progress;
              return (
                <div key={p.playerId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold">{p.playerId === Number(playerId) ? "🔴 أنت" : `🔵 ${p.username}`}</span>
                    <span>{Math.round(prog)}%</span>
                  </div>
                  <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${p.playerId === Number(playerId) ? "bg-red-500" : "bg-blue-500"}`}
                      style={{ width: `${prog}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <button
            onPointerDown={startHold}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onTouchStart={startHold}
            onTouchEnd={stopHold}
            className="w-full bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-black text-2xl py-8 rounded-2xl select-none touch-none shadow-lg shadow-red-900/50"
          >
            🚀 اضغط للتسارع!
          </button>
          <p className="text-center text-muted-foreground text-xs">اضغط باستمرار لتسريع سيارتك</p>
        </div>
      )}

      {status === "finished" && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h2 className="text-xl font-black text-center">🏁 نتائج السباق</h2>
          <div className="space-y-2">
            {results.map(r => (
              <div key={r.playerId} className={`flex items-center justify-between p-3 rounded-xl border ${r.playerId === Number(playerId) ? "border-primary/40 bg-primary/10" : "border-border bg-muted/30"}`}>
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : `${r.rank}.`}</span>
                  <div>
                    <p className="font-bold">{r.username}{r.playerId === Number(playerId) ? " (أنت)" : ""}</p>
                    <p className="text-xs text-muted-foreground">{r.finished ? "أنهى السباق ✅" : `${Math.round(r.progress)}%`}</p>
                  </div>
                </div>
                {r.prize > 0 && <span className="text-green-400 font-black text-lg">+{r.prize}$</span>}
              </div>
            ))}
          </div>
          <button onClick={resetRace} className="w-full bg-primary text-primary-foreground font-bold py-3 rounded-xl hover:opacity-90 transition">
            🔄 سباق جديد
          </button>
        </div>
      )}
    </div>
  );
}

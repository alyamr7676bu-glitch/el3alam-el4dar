import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetPlayer,
  getGetPlayerQueryKey,
  useGetRecentEvents,
  useStealFromPlayer,
  useFileCourt,
  useTrade,
  useBuyHacker,
  useBuyProtection,
  useClaimSalary,
  useListPlayers,
  useGetCompetitions,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Swords, Scale, TrendingUp, Banknote, Shield, Cpu, Activity, Trophy, Lock, Lightbulb, Zap } from "lucide-react";

export default function GamePage() {
  const { playerId } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: player, isLoading } = useGetPlayer(playerId!, {
    query: { enabled: !!playerId, queryKey: getGetPlayerQueryKey(playerId!), refetchInterval: 5000 },
  });
  const { data: events } = useGetRecentEvents({ query: { refetchInterval: 5000 } as any });
  const { data: players } = useListPlayers({ query: { refetchInterval: 10000 } as any });
  const { data: competitions = [] } = useGetCompetitions({ query: { refetchInterval: 15000 } as any });

  const claimSalary   = useClaimSalary();
  const buyHacker     = useBuyHacker();
  const buyProtection = useBuyProtection();
  const steal         = useStealFromPlayer();
  const court         = useFileCourt();
  const trade         = useTrade();

  const [targetId,    setTargetId]    = useState("");
  const [suspectId,   setSuspectId]   = useState("");
  const [tradeAmount, setTradeAmount] = useState("");

  // Hacker states
  const [hackTarget, setHackTarget]   = useState("");
  const [hackPassword, setHackPassword] = useState("");
  const [hackHint, setHackHint]       = useState("");
  const [hackLoading, setHackLoading] = useState(false);

  const inv = (qk?: any[]) =>
    queryClient.invalidateQueries({ queryKey: qk ?? getGetPlayerQueryKey(playerId!) });

  const postHack = async (endpoint: string, body: object) => {
    const res = await fetch(`/api/game/hacker/${endpoint}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    return res.json();
  };

  const handleSuperSteal = async () => {
    if (!hackTarget) return;
    setHackLoading(true);
    const res = await postHack("super-steal", { attackerId: playerId, targetId: +hackTarget });
    setHackLoading(false);
    if (res.success) { inv(); toast({ title: res.message }); setHackTarget(""); }
    else { toast({ title: res.message, variant: "destructive" }); }
  };

  const handleBankHint = async () => {
    if (!hackTarget) return;
    setHackLoading(true);
    const res = await postHack("bank-hint", { attackerId: playerId, targetId: +hackTarget });
    setHackLoading(false);
    if (res.success) { setHackHint(res.hint); toast({ title: res.message }); }
    else { toast({ title: res.message, variant: "destructive" }); }
  };

  const handleBankHack = async () => {
    if (!hackTarget || !hackPassword) return;
    setHackLoading(true);
    const res = await postHack("bank-hack", { attackerId: playerId, targetId: +hackTarget, guessPassword: hackPassword });
    setHackLoading(false);
    if (res.success) { inv(); toast({ title: res.message }); setHackTarget(""); setHackPassword(""); setHackHint(""); }
    else { toast({ title: res.message, variant: "destructive" }); }
  };

  if (isLoading || !player) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-28 w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}
        </div>
      </div>
    );
  }

  const others     = players?.filter((p) => p.id !== player.id) ?? [];
  const isProtected = !!player.protectionUntil && new Date(player.protectionUntil) > new Date();

  return (
    <div className="space-y-3 animate-in fade-in duration-300">

      {/* Stats bar */}
      <Card className="border-primary/20 bg-card/60">
        <CardContent className="p-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <p className="font-black text-base leading-tight">{player.username}</p>
              <div className="flex gap-1.5 mt-1 flex-wrap">
                <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20 px-1.5 py-0">
                  مستوى {player.level}
                </Badge>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0">{player.job}</Badge>
                {player.hasHacker && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-purple-400 border-purple-500/30">هاكر</Badge>
                )}
                {isProtected && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-blue-400 border-blue-500/30">محمي</Badge>
                )}
              </div>
            </div>
            <div className="flex gap-3 text-center">
              <div>
                <p className="text-[10px] text-muted-foreground font-mono">كاش</p>
                <p className="text-base font-black text-green-400">${player.cash}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground font-mono">بنك</p>
                <p className="text-base font-black text-blue-400">${player.bankBalance}</p>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground font-mono">XP</p>
                <p className="text-base font-black text-purple-400">{player.xp}</p>
              </div>
            </div>
          </div>
          <div className="mt-2">
            <div className="h-1.5 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${player.xp % 100}%` }} />
            </div>
            <p className="text-[10px] text-muted-foreground mt-0.5 font-mono">{player.xp % 100}/100 XP للمستوى التالي</p>
          </div>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

        {/* Steal */}
        <Card className="border-border/50 bg-card/50">
          <CardContent className="p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Swords className="w-4 h-4 text-destructive shrink-0" />
              سرقة
              <span className="text-xs text-muted-foreground font-normal mr-auto">
                {player.stealsUsedToday}/{player.hasHacker ? 3 : 1} اليوم
              </span>
            </div>
            <select
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              data-testid="select-steal-target"
            >
              <option value="">اختر هدفاً...</option>
              {others.map((p) => (
                <option key={p.id} value={p.id}>{p.username} {p.balanceHidden ? "— 🔒" : `— $${p.cash}`}</option>
              ))}
            </select>
            <Button
              size="sm" variant="destructive" className="w-full"
              data-testid="button-steal"
              onClick={() =>
                steal.mutate(
                  { data: { attackerId: playerId!, targetId: parseInt(targetId) } },
                  {
                    onSuccess: (res) => { inv(); toast({ title: res.message }); setTargetId(""); },
                    onError: (err: any) => toast({ title: "خطأ", description: err?.message, variant: "destructive" }),
                  }
                )
              }
              disabled={steal.isPending || !targetId}
            >
              {steal.isPending ? "جاري..." : "سرق!"}
            </Button>
          </CardContent>
        </Card>

        {/* Court */}
        <Card className="border-border/50 bg-card/50">
          <CardContent className="p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Scale className="w-4 h-4 text-yellow-400 shrink-0" />
              المحكمة
            </div>
            <select
              className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              value={suspectId}
              onChange={(e) => setSuspectId(e.target.value)}
              data-testid="select-court-suspect"
            >
              <option value="">اتهم مشتبهاً...</option>
              {others.map((p) => (
                <option key={p.id} value={p.id}>{p.username}</option>
              ))}
            </select>
            <Button
              size="sm" variant="secondary" className="w-full"
              data-testid="button-court"
              onClick={() =>
                court.mutate(
                  { data: { plaintiffId: playerId!, suspectId: parseInt(suspectId) } },
                  {
                    onSuccess: (res) => { inv(); toast({ title: res.message }); setSuspectId(""); },
                    onError: (err: any) => toast({ title: "خطأ", description: err?.message, variant: "destructive" }),
                  }
                )
              }
              disabled={court.isPending || !suspectId}
            >
              {court.isPending ? "جاري..." : "قدم قضية"}
            </Button>
          </CardContent>
        </Card>

        {/* Trade */}
        <Card className="border-border/50 bg-card/50">
          <CardContent className="p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <TrendingUp className="w-4 h-4 text-primary shrink-0" />
              مضاربة
              <span className="text-xs text-muted-foreground font-normal mr-auto">50% تضاعف أو تخسر</span>
            </div>
            <Input
              type="number"
              placeholder="المبلغ (10$ على الأقل)"
              value={tradeAmount}
              onChange={(e) => setTradeAmount(e.target.value)}
              className="h-9 text-sm"
              data-testid="input-trade-amount"
            />
            <Button
              size="sm" className="w-full"
              data-testid="button-trade"
              onClick={() =>
                trade.mutate(
                  { data: { playerId: playerId!, amount: parseInt(tradeAmount) } },
                  {
                    onSuccess: (res) => { inv(); toast({ title: res.message }); setTradeAmount(""); },
                    onError: (err: any) => toast({ title: "خطأ", description: err?.message, variant: "destructive" }),
                  }
                )
              }
              disabled={trade.isPending || !tradeAmount}
            >
              {trade.isPending ? "جاري..." : "راهن"}
            </Button>
          </CardContent>
        </Card>

        {/* Upgrades */}
        <Card className="border-border/50 bg-card/50">
          <CardContent className="p-3 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold mb-1">
              <Banknote className="w-4 h-4 text-green-400 shrink-0" />
              ترقيات ومهام
            </div>
            <Button
              size="sm" variant="outline" className="w-full justify-start gap-2 h-8 text-xs"
              data-testid="button-salary"
              onClick={() =>
                claimSalary.mutate(
                  { data: { playerId: playerId! } },
                  {
                    onSuccess: (res) => { inv(); toast({ title: res.message }); },
                    onError: (err: any) => toast({ title: "خطأ", description: err?.message, variant: "destructive" }),
                  }
                )
              }
              disabled={claimSalary.isPending}
            >
              <Banknote className="w-3.5 h-3.5 shrink-0" />
              راتب يومي (${player.salary})
            </Button>
            <Button
              size="sm" variant="outline" className="w-full justify-start gap-2 h-8 text-xs"
              data-testid="button-protection"
              onClick={() =>
                buyProtection.mutate(
                  { data: { playerId: playerId! } },
                  {
                    onSuccess: (res) => { inv(); toast({ title: res.message }); },
                    onError: (err: any) => toast({ title: "خطأ", description: err?.message, variant: "destructive" }),
                  }
                )
              }
              disabled={buyProtection.isPending || isProtected}
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              {isProtected ? "محمي بالفعل" : "حماية 2 أيام ($200)"}
            </Button>
            <Button
              size="sm" variant="outline" className="w-full justify-start gap-2 h-8 text-xs"
              data-testid="button-hacker"
              onClick={() =>
                buyHacker.mutate(
                  { data: { playerId: playerId! } },
                  {
                    onSuccess: (res) => { inv(); toast({ title: res.message }); },
                    onError: (err: any) => toast({ title: "خطأ", description: err?.message, variant: "destructive" }),
                  }
                )
              }
              disabled={buyHacker.isPending || player.hasHacker}
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" />
              {player.hasHacker ? "الهاكر مفعّل" : "هاكر ($400) — 3 سرقات/يوم"}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Hacker Section — shown only when hacker active */}
      {player.hasHacker && (
        <Card className="border-purple-500/20 bg-purple-500/5">
          <CardContent className="p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-purple-400">
              <Zap className="w-4 h-4 shrink-0" />
              قسم الهاكر
              <span className="text-xs text-muted-foreground font-normal mr-auto">
                سرقة خارقة: {player.stealsUsedToday}/2
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                value={hackTarget}
                onChange={(e) => { setHackTarget(e.target.value); setHackHint(""); setHackPassword(""); }}
              >
                <option value="">اختر هدفاً...</option>
                {others.map((p) => (
                  <option key={p.id} value={p.id}>{p.username} {p.balanceHidden ? "— 🔒" : `— $${p.cash}`}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <Button
                  size="sm" variant="outline" className="flex-1 h-9 text-xs"
                  onClick={handleBankHint}
                  disabled={hackLoading || !hackTarget}
                >
                  <Lightbulb className="w-3.5 h-3.5 ml-1" />
                  تلميح
                </Button>
                <Button
                  size="sm" variant="destructive" className="flex-1 h-9 text-xs"
                  onClick={handleSuperSteal}
                  disabled={hackLoading || !hackTarget || player.stealsUsedToday < 2}
                >
                  <Zap className="w-3.5 h-3.5 ml-1" />
                  سرقة خارقة (25%)
                </Button>
              </div>
            </div>
            {hackHint && (
              <div className="text-xs text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-2">
                💡 تلميح الذكاء الاصطناعي: {hackHint}
              </div>
            )}
            <div className="flex gap-2">
              <Input
                type="text"
                placeholder="ادخل باسورد البنك"
                value={hackPassword}
                onChange={(e) => setHackPassword(e.target.value)}
                className="h-9 text-sm flex-1"
              />
              <Button
                size="sm" className="h-9 bg-purple-600 hover:bg-purple-700 text-white text-xs"
                onClick={handleBankHack}
                disabled={hackLoading || !hackTarget || !hackPassword}
              >
                <Lock className="w-3.5 h-3.5 ml-1" />
                اختراق البنك (50%)
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground">
              السرقة الخارقة تسرق 25% من الكاش. اختراق البنك يحتاج باسورد صحيح ويسرق 50% من البنك.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Competitions */}
      {competitions.length > 0 && (
        <Card className="border-yellow-500/20 bg-card/50">
          <CardContent className="p-3">
            <div className="flex items-center gap-2 text-sm font-bold mb-2 text-yellow-400">
              <Trophy className="w-4 h-4 shrink-0" />
              مسابقات نشطة
            </div>
            <div className="space-y-2">
              {(competitions as any[]).filter((c) => c.status === "active").map((c: any) => (
                <div key={c.id} className="border border-yellow-500/20 rounded-lg p-3 bg-yellow-500/5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-sm">{c.title}</span>
                    <Badge className="bg-yellow-500/20 text-yellow-300 border-yellow-500/30 text-xs">
                      🏆 {c.prize}$
                    </Badge>
                  </div>
                  {c.description && (
                    <p className="text-xs text-muted-foreground mt-1 whitespace-pre-line">{c.description}</p>
                  )}
                </div>
              ))}
              {(competitions as any[]).filter((c) => c.status === "active").length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-2">لا توجد مسابقات نشطة حالياً</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Activity feed */}
      <Card className="border-border/50 bg-card/50">
        <CardContent className="p-3">
          <div className="flex items-center gap-2 text-sm font-bold mb-2">
            <Activity className="w-4 h-4 text-primary shrink-0" />
            السوق السوداء — أحداث مباشرة
            <span className="mr-auto relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
          </div>
          <ScrollArea className="h-40">
            <div className="space-y-2 pl-1">
              {events?.length ? (
                events.map((ev) => (
                  <div key={ev.id} className="text-xs border-r-2 border-primary/40 pr-2 py-0.5">
                    <span className="text-muted-foreground font-mono">
                      {new Date(ev.createdAt).toLocaleTimeString("ar-EG")}
                    </span>
                    <p className="mt-0.5 text-foreground/90">{ev.description}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted-foreground py-4 text-center">لا توجد أحداث حديثة...</p>
              )}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetPlayer,
  getGetPlayerQueryKey,
  useListPlayers,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { ShieldAlert, Zap, Lightbulb, Lock } from "lucide-react";

export default function HackerPage() {
  const { playerId } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: player, isLoading } = useGetPlayer(playerId!, {
    query: { enabled: !!playerId, queryKey: getGetPlayerQueryKey(playerId!), refetchInterval: 5000 },
  });
  const { data: players } = useListPlayers({ query: { refetchInterval: 10000 } as any });

  const [hackTarget, setHackTarget] = useState("");
  const [hackPassword, setHackPassword] = useState("");
  const [hackHint, setHackHint] = useState("");
  const [hackLoading, setHackLoading] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: getGetPlayerQueryKey(playerId!) });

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
    if (res.success) { refresh(); toast({ title: res.message }); setHackTarget(""); }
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
    if (res.success) { refresh(); toast({ title: res.message }); setHackTarget(""); setHackPassword(""); setHackHint(""); }
    else { toast({ title: res.message, variant: "destructive" }); }
  };

  if (isLoading || !player) {
    return <Skeleton className="h-96 w-full max-w-2xl mx-auto" />;
  }

  const hackerActive = player.hasHacker && !!player.hackerUntil && new Date(player.hackerUntil) > new Date();

  if (!hackerActive) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-500 pt-10">
        <Card className="border-border shadow-2xl bg-card">
          <CardHeader className="text-center pb-6">
            <div className="mx-auto w-16 h-16 bg-purple-500/10 flex items-center justify-center rounded-2xl mb-4 border border-purple-500/20">
              <ShieldAlert className="w-8 h-8 text-purple-400" />
            </div>
            <CardTitle className="text-3xl font-black">قسم الهاكر</CardTitle>
            <CardDescription>ليس لديك صلاحيات الهاكر حالياً.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            <p className="text-muted-foreground">يمكنك شراء الهاكر من الصفحة الرئيسية بـ $400.</p>
            <p className="text-sm text-muted-foreground">الهاكر يعطيك 3 سرقات يومياً (2 عادية + 1 خارقة) وإمكانية اختراق بنوك اللاعبين.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-500 pt-10">
      <Card className="border-purple-500/20 bg-purple-500/5">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto w-16 h-16 bg-purple-500/10 flex items-center justify-center rounded-2xl mb-4 border border-purple-500/20">
            <ShieldAlert className="w-8 h-8 text-purple-400" />
          </div>
          <CardTitle className="text-3xl font-black">قسم الهاكر</CardTitle>
          <CardDescription>
            سرقات اليوم: {player.stealsUsedToday}/3
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              value={hackTarget}
              onChange={(e) => { setHackTarget(e.target.value); setHackHint(""); setHackPassword(""); }}
            >
              <option value="">اختر هدفاً...</option>
              {(players ?? []).filter((p) => p.id !== player.id).map((p) => (
                <option key={p.id} value={p.id}>{p.username} {p.balanceHidden ? "— 🔒" : `— $${p.cash}`}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 h-10 text-sm"
                onClick={handleBankHint}
                disabled={hackLoading || !hackTarget}
              >
                <Lightbulb className="w-4 h-4 ml-1" />
                تلميح البنك
              </Button>
              <Button
                variant="destructive"
                className="flex-1 h-10 text-sm"
                onClick={handleSuperSteal}
                disabled={hackLoading || !hackTarget || player.stealsUsedToday >= 3}
              >
                <Zap className="w-4 h-4 ml-1" />
                سرقة خارقة (25%)
              </Button>
            </div>
          </div>

          {hackHint && (
            <div className="text-sm text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3">
              <Lightbulb className="w-4 h-4 inline ml-1" />
              تلميح الذكاء الاصطناعي: {hackHint}
            </div>
          )}

          <div className="flex gap-2">
            <Input
              type="text"
              placeholder="باسورد البنك المستهدف"
              value={hackPassword}
              onChange={(e) => setHackPassword(e.target.value)}
              className="h-10 text-sm flex-1"
            />
            <Button
              className="h-10 bg-purple-600 hover:bg-purple-700 text-white text-sm"
              onClick={handleBankHack}
              disabled={hackLoading || !hackTarget || !hackPassword}
            >
              <Lock className="w-4 h-4 ml-1" />
              اختراق البنك (50%)
            </Button>
          </div>

          <div className="bg-muted/50 p-3 rounded-lg text-xs text-muted-foreground border border-border/50">
            <p>السرقة الخارقة: تسرق 25% من كاش الضحية (متاحة بعد 2 سرقات عادية).</p>
            <p>اختراق البنك: يحتاج باسورد صحيح، تسرق 50% من رصيد البنك.</p>
            <p>تلميح البنك: يعطيك معلومة عن باسورد الضحية (تغير في كل محاولة).</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

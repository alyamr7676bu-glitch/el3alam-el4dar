import { useAuth } from "@/hooks/use-auth";
import { useGetPlayerMissions, useClaimMission } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Star, CheckCircle, Clock, Gift, RefreshCw, Target, Calendar, CalendarDays } from "lucide-react";

const REQUIREMENT_LABELS: Record<string, string> = {
  steal_success: "سرقة ناجحة",
  court_success: "اكتشاف سارق",
  trade_win: "فوز في التداول",
  trade_any: "تداول (أي نتيجة)",
  comp_participate: "مشاركة في مسابقة",
  comp_win: "فوز في مسابقة",
  online_hours: "دقيقة أونلاين",
  bank_deposit: "إيداع في البنك",
  invest_buy: "شراء من السوق",
  invest_sell: "بيع من السوق",
};

export default function MissionsPage() {
  const { playerId } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: missions = [], isLoading, refetch } = useGetPlayerMissions(
    playerId ?? 0,
    { query: { enabled: !!playerId, refetchInterval: 15000 } as any }
  );

  const claimMission = useClaimMission();

  const handleClaim = (missionId: number) => {
    claimMission.mutate(
      { data: { playerId: playerId!, missionId } },
      {
        onSuccess: r => {
          toast({ title: (r as any).message, variant: (r as any).success ? "default" : "destructive" });
          refetch();
          queryClient.invalidateQueries({ queryKey: ["/players"] });
        },
        onError: () => toast({ title: "خطأ", variant: "destructive" }),
      }
    );
  };

  const dailyMissions = (missions as any[]).filter(m => m.type === "daily");
  const weeklyMissions = (missions as any[]).filter(m => m.type === "weekly");

  const MissionCard = ({ mission }: { mission: any }) => {
    const pct = Math.min(100, Math.round((mission.progress / mission.requirementCount) * 100));
    const canClaim = mission.completed && !mission.claimed;

    return (
      <div className={`rounded-xl p-4 border transition-all ${
        mission.claimed
          ? "border-border/20 bg-muted/10 opacity-60"
          : mission.completed
            ? "border-green-500/40 bg-green-900/10"
            : "border-border/40 bg-card/60"
      }`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-1">
              {mission.completed ? (
                <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
              ) : (
                <Target className="w-4 h-4 text-muted-foreground shrink-0" />
              )}
              <span className="font-bold text-sm truncate">{mission.title}</span>
            </div>
            <p className="text-xs text-muted-foreground mb-2">{mission.description}</p>

            {/* Progress bar */}
            {!mission.claimed && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{REQUIREMENT_LABELS[mission.requirementType] || mission.requirementType}</span>
                  <span className="font-mono">{mission.progress}/{mission.requirementCount}</span>
                </div>
                <div className="w-full bg-muted/30 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-all ${mission.completed ? "bg-green-500" : "bg-primary"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-1 text-yellow-400 font-bold text-sm">
              <Gift className="w-3.5 h-3.5" />
              {mission.reward}$
            </div>
            {canClaim && (
              <Button
                size="sm"
                className="bg-green-600 hover:bg-green-700 text-white h-7 px-2.5 text-xs"
                onClick={() => handleClaim(mission.id)}
                disabled={claimMission.isPending}
              >
                <Star className="w-3 h-3 ml-1" />
                استلام
              </Button>
            )}
            {mission.claimed && (
              <Badge variant="outline" className="text-[10px] border-green-500/30 text-green-400">✓ تم الاستلام</Badge>
            )}
            {!mission.completed && !mission.claimed && (
              <Badge variant="outline" className="text-[10px]">
                <Clock className="w-2.5 h-2.5 ml-1" />
                {pct}%
              </Badge>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (!playerId) return null;

  return (
    <div className="space-y-5 max-w-2xl" dir="rtl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-black">المهام</h1>
        </div>
        <Button size="sm" variant="ghost" onClick={() => refetch()}>
          <RefreshCw className="w-4 h-4" />
        </Button>
      </div>

      {isLoading && (
        <p className="text-sm text-muted-foreground text-center py-8">جارٍ التحميل...</p>
      )}

      {/* Daily missions */}
      <Card className="border-orange-500/20 bg-card/60">
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-base flex items-center gap-2 text-orange-400">
            <Calendar className="w-4 h-4" /> المهام اليومية
            <Badge variant="secondary" className="text-[10px] mr-auto">تتجدد كل يوم</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-2">
          {dailyMissions.length === 0 && !isLoading && (
            <p className="text-sm text-muted-foreground text-center py-4">لا توجد مهام يومية حالياً</p>
          )}
          {dailyMissions.map((m: any) => <MissionCard key={m.id} mission={m} />)}
        </CardContent>
      </Card>

      {/* Weekly missions */}
      <Card className="border-purple-500/20 bg-card/60">
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-base flex items-center gap-2 text-purple-400">
            <CalendarDays className="w-4 h-4" /> المهام الأسبوعية
            <Badge variant="secondary" className="text-[10px] mr-auto">تتجدد كل أسبوع</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-2">
          {weeklyMissions.length === 0 && !isLoading && (
            <p className="text-sm text-muted-foreground text-center py-4">لا توجد مهام أسبوعية حالياً</p>
          )}
          {weeklyMissions.map((m: any) => <MissionCard key={m.id} mission={m} />)}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground text-center">
        3 مهام يومية + 3 مهام أسبوعية عشوائية لكل لاعب • تتجدد تلقائياً
      </p>
    </div>
  );
}

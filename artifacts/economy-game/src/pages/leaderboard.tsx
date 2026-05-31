import { useListPlayers } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Trophy, Swords, ShieldAlert, EyeOff, Circle } from "lucide-react";

export default function LeaderboardPage() {
  const { data: players, isLoading } = useListPlayers({
    query: { refetchInterval: 10000 } as any
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1,2,3,4,5].map(i => <Skeleton key={i} className="h-16 w-full" />)}
      </div>
    );
  }

  // Protected players are sorted by level; others by net worth
  const sortedPlayers = [...(players || [])].sort((a, b) => {
    if (!a.balanceHidden && !b.balanceHidden)
      return (b.cash + b.bankBalance) - (a.cash + a.bankBalance);
    if (a.balanceHidden && !b.balanceHidden) return 1;
    if (!a.balanceHidden && b.balanceHidden) return -1;
    return b.level - a.level;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center gap-3 bg-card p-4 rounded-lg border border-border shadow-sm">
        <Trophy className="w-6 h-6 text-yellow-500" />
        <h1 className="text-2xl font-black">قائمة أغنياء المدينة</h1>
      </div>

      <div className="space-y-3">
        {sortedPlayers.map((player, idx) => (
          <Card key={player.id} className="bg-card/50 hover:bg-card transition-colors overflow-hidden border-border/50">
            <div className="flex items-center p-4">
              
              <div className="w-12 h-12 flex-shrink-0 flex items-center justify-center font-black text-xl text-muted-foreground border-r border-border/50">
                #{idx + 1}
              </div>
              
              <div className="flex-1 px-4">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-bold text-lg">{player.username}</h3>
                  <Circle className={`w-2 h-2 rounded-full ${player.isOnline ? "fill-green-500 text-green-500" : "fill-gray-500 text-gray-500"}`} />
                  {player.hasHacker && <Swords className="w-4 h-4 text-purple-500" />}
                  {player.protectionUntil && new Date(player.protectionUntil) > new Date() && (
                    <ShieldAlert className="w-4 h-4 text-blue-500" />
                  )}
                </div>
                <div className="flex gap-2 text-xs">
                  <Badge variant="outline" className="text-muted-foreground">مستوى {player.level}</Badge>
                  <Badge variant="secondary" className="bg-secondary/10 text-secondary-foreground">{player.job}</Badge>
                  {player.isOnline ? (
                    <Badge className="bg-green-500/10 text-green-400 border-green-500/20 text-[10px]">متصل</Badge>
                  ) : (
                    <Badge className="bg-gray-500/10 text-gray-400 border-gray-500/20 text-[10px]">غير متصل</Badge>
                  )}
                </div>
              </div>

              <div className="text-left font-mono">
                {player.balanceHidden ? (
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1 text-muted-foreground font-bold text-lg">
                      <EyeOff className="w-4 h-4 text-blue-400" />
                      <span className="text-blue-400">مخفي</span>
                    </div>
                    <div className="text-muted-foreground text-xs">محمي بالحماية</div>
                  </div>
                ) : (
                  <>
                    <div className="text-green-500 font-bold text-lg">${player.cash + player.bankBalance}</div>
                    <div className="text-muted-foreground text-xs">صافي الثروة</div>
                  </>
                )}
              </div>

            </div>
          </Card>
        ))}
        {!sortedPlayers.length && (
          <div className="text-center p-12 text-muted-foreground border border-border rounded-lg bg-card/30">
            لا يوجد لاعبين حتى الآن.
          </div>
        )}
      </div>
    </div>
  );
}
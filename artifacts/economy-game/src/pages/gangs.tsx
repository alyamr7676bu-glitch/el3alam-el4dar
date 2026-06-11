import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  useListGangs, useGetGang, useGetGangInvites,
  useCreateGang, useInviteToGang, useRespondGangInvite, useLeaveGang, useListPlayers,
  useUpdateGangImage,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Swords, Shield, Users, Plus, LogOut, Send, Star, CheckCircle, XCircle,
  Crown, UserPlus, RefreshCw,
} from "lucide-react";

export default function GangsPage() {
  const { playerId } = useAuth();
  const { toast } = useToast();
  const [view, setView] = useState<"list" | "detail" | "create">("list");
  const [selectedGangId, setSelectedGangId] = useState<number | null>(null);
  const [createName, setCreateName] = useState("");
  const [createType, setCreateType] = useState<"gang" | "alliance">("gang");
  const [inviteTarget, setInviteTarget] = useState("");

  const { data: gangs = [], refetch: refetchGangs } = useListGangs({ query: { refetchInterval: 8000 } as any });
  const { data: gangDetail, refetch: refetchDetail } = useGetGang(
    selectedGangId ?? 0,
    { query: { enabled: !!selectedGangId, refetchInterval: 6000 } as any }
  );
  const { data: invites = [], refetch: refetchInvites } = useGetGangInvites(
    playerId ?? 0,
    { query: { enabled: !!playerId, refetchInterval: 8000 } as any }
  );
  const { data: players = [] } = useListPlayers({ query: { refetchInterval: 15000 } as any });

  const createGang = useCreateGang();
  const inviteToGang = useInviteToGang();
  const respondInvite = useRespondGangInvite();
  const leaveGang = useLeaveGang();
  const updateGangImage = useUpdateGangImage();

  const [gangImageUrl, setGangImageUrl] = useState("");

  const me = players.find((p: any) => p.id === playerId);
  const myGangId = (me as any)?.gangId ?? null;
  const myGang = myGangId ? gangs.find((g: any) => g.id === myGangId) : null;

  const showResult = (r: any) => {
    toast({ title: r.message, variant: r.success ? "default" : "destructive" });
    refetchGangs(); refetchDetail(); refetchInvites();
  };

  const handleCreate = () => {
    if (!createName.trim()) return;
    createGang.mutate(
      { data: { playerId: playerId!, name: createName.trim(), type: createType } },
      { onSuccess: r => { showResult(r); if (r.success) { setView("list"); setCreateName(""); } }, onError: () => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  const handleInvite = () => {
    const target = players.find((p: any) => p.username === inviteTarget.trim());
    if (!target) { toast({ title: "لاعب غير موجود", variant: "destructive" }); return; }
    inviteToGang.mutate(
      { data: { inviterId: playerId!, targetPlayerId: target.id } },
      { onSuccess: r => { showResult(r); setInviteTarget(""); }, onError: () => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  const handleRespond = (inviteId: number, accept: boolean) => {
    respondInvite.mutate(
      { data: { playerId: playerId!, inviteId, accept } },
      { onSuccess: r => showResult(r), onError: () => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  const handleLeave = () => {
    if (!confirm("هل أنت متأكد أنك تريد مغادرة العصابة/التحالف؟")) return;
    leaveGang.mutate(
      { data: { playerId: playerId! } },
      { onSuccess: r => showResult(r), onError: () => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  const typeIcon = (type: string) => type === "gang" ? <Swords className="w-3.5 h-3.5 text-red-400" /> : <Shield className="w-3.5 h-3.5 text-blue-400" />;
  const typeLabel = (type: string) => type === "gang" ? "عصابة" : "تحالف";
  const typeColor = (type: string) => type === "gang" ? "border-red-500/30 bg-red-900/10" : "border-blue-500/30 bg-blue-900/10";

  return (
    <div className="space-y-4 max-w-2xl" dir="rtl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Swords className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-black">العصابات والتحالفات</h1>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => { refetchGangs(); refetchInvites(); }}>
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Pending invites */}
      {invites.length > 0 && (
        <Card className="border-yellow-500/30 bg-yellow-900/10">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center gap-2 font-bold text-yellow-400 mb-2">
              <Star className="w-4 h-4" /> دعوات معلقة ({invites.length})
            </div>
            {(invites as any[]).map((inv: any) => (
              <div key={inv.inviteId} className="flex items-center justify-between bg-muted/20 rounded-lg p-3">
                <div>
                  <div className="font-bold text-sm flex items-center gap-1.5">
                    {typeIcon(inv.gangType)} {inv.gangName}
                    <Badge variant="outline" className="text-[10px]">{typeLabel(inv.gangType)}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">دعوة من: {inv.invitedBy}</div>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" className="bg-green-600 hover:bg-green-700 h-8 px-3" onClick={() => handleRespond(inv.inviteId, true)} disabled={respondInvite.isPending}>
                    <CheckCircle className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" className="border-red-500/50 text-red-400 hover:bg-red-900/10 h-8 px-3" onClick={() => handleRespond(inv.inviteId, false)} disabled={respondInvite.isPending}>
                    <XCircle className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* My gang */}
      {myGang && (
        <Card className={`border-2 ${typeColor(myGang.type)}`}>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                {typeIcon(myGang.type)}
                <span className="font-black text-lg">{myGang.name}</span>
                <Badge>{typeLabel(myGang.type)}</Badge>
                <Badge variant="secondary">مستوى {myGang.level}</Badge>
              </div>
              <Button size="sm" variant="outline" className="text-red-400 border-red-500/30 hover:bg-red-900/10 text-xs" onClick={handleLeave} disabled={leaveGang.isPending}>
                <LogOut className="w-3 h-3 ml-1" /> مغادرة
              </Button>
            </div>
            <div className="text-xs text-muted-foreground">
              {myGang.type === "gang"
                ? `🗡️ بونص سرقة: +${myGang.level * 25}$ لكل سرقة`
                : `📈 بونص تداول: +${Math.min(25, myGang.level * 5)}% فرصة ربح`}
            </div>
            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {myGang.memberCount} أعضاء</span>
              <span className="flex items-center gap-1"><Star className="w-3 h-3" /> {(myGang as any).xp} XP</span>
            </div>

            {/* Gang image */}
            {(myGang as any)?.imageUrl && (
              <div className="mt-3">
                <img src={(myGang as any).imageUrl} alt="" className="w-full max-h-32 object-cover rounded-xl border border-border/40" />
              </div>
            )}

            {/* Invite section */}
            <div className="mt-3 pt-3 border-t border-border/30">
              <div className="flex items-center gap-2 mb-1.5">
                <UserPlus className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-bold">دعوة لاعب</span>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="اسم اللاعب..."
                  value={inviteTarget}
                  onChange={e => setInviteTarget(e.target.value)}
                  className="h-8 text-sm"
                  list="player-list"
                />
                <datalist id="player-list">
                  {(players as any[]).filter(p => p.id !== playerId && !(p as any).gangId).map((p: any) => (
                    <option key={p.id} value={p.username} />
                  ))}
                </datalist>
                <Button size="sm" className="h-8" onClick={handleInvite} disabled={inviteToGang.isPending || !inviteTarget.trim()}>
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {/* Leader: update gang image */}
            {(gangs as any[]).find((g: any) => g.id === myGangId) && (() => {
              const myMemberDetail = (gangDetail as any)?.members?.find((m: any) => m.playerId === playerId);
              if (myMemberDetail?.role !== "leader") return null;
              return (
                <div className="mt-3 pt-3 border-t border-border/30 space-y-2">
                  <div className="text-xs font-bold text-muted-foreground">🖼️ تحديث صورة العصابة (القائد فقط)</div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="رابط الصورة..."
                      value={gangImageUrl}
                      onChange={e => setGangImageUrl(e.target.value)}
                      className="h-8 text-sm flex-1"
                    />
                    <Button
                      size="sm"
                      className="h-8 px-3"
                      disabled={updateGangImage.isPending}
                      onClick={() => {
                        updateGangImage.mutate(
                          { data: { playerId: playerId!, imageUrl: gangImageUrl.trim() } },
                          { onSuccess: r => { showResult(r); setGangImageUrl(""); refetchDetail(); refetchGangs(); }, onError: () => toast({ title: "خطأ", variant: "destructive" }) }
                        );
                      }}
                    >
                      حفظ
                    </Button>
                  </div>
                </div>
              );
            })()}
          </CardContent>
        </Card>
      )}

      {/* Create gang (only if not in one) */}
      {!myGangId && (
        <Card className="border-primary/20 bg-card/60">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-2 font-bold"><Plus className="w-4 h-4 text-primary" /> إنشاء عصابة/تحالف (3,000$)</div>
            <div className="flex gap-2">
              <Input placeholder="اسم العصابة/التحالف..." value={createName} onChange={e => setCreateName(e.target.value)} className="h-9 text-sm flex-1" maxLength={30} />
              <select
                value={createType}
                onChange={e => setCreateType(e.target.value as "gang" | "alliance")}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm focus:outline-none"
              >
                <option value="gang">⚔️ عصابة</option>
                <option value="alliance">🛡️ تحالف</option>
              </select>
            </div>
            <div className="text-xs text-muted-foreground space-y-1">
              <div>⚔️ <b>عصابة:</b> بونص +25$ لكل سرقة لكل مستوى</div>
              <div>🛡️ <b>تحالف:</b> بونص +5% فرصة ربح تداول لكل مستوى (حتى +25%)</div>
            </div>
            <Button
              className="w-full"
              disabled={createGang.isPending || !createName.trim()}
              onClick={handleCreate}
            >
              {createGang.isPending ? "جارٍ الإنشاء..." : `أنشئ ${createType === "gang" ? "العصابة" : "التحالف"}`}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* All gangs list */}
      <Card className="border-border/30 bg-card/60">
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-base flex items-center gap-2"><Users className="w-4 h-4" /> جميع العصابات والتحالفات</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-2">
          {(gangs as any[]).length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">لا توجد عصابات حتى الآن</p>
          )}
          {(gangs as any[]).map((gang: any) => (
            <div
              key={gang.id}
              className={`flex items-center justify-between rounded-lg p-3 border cursor-pointer hover:bg-muted/20 transition-colors ${gang.id === myGangId ? (typeColor(gang.type) + " border-2") : "border-border/30"}`}
              onClick={() => { setSelectedGangId(gang.id); setView("detail"); }}
            >
              <div className="flex items-center gap-2">
                {gang.imageUrl
                  ? <img src={gang.imageUrl} alt="" className="w-8 h-8 rounded-full object-cover border border-border/40 shrink-0" />
                  : typeIcon(gang.type)
                }
                <div>
                  <div className="font-bold text-sm flex items-center gap-1.5">
                    {gang.name}
                    {gang.id === myGangId && <Crown className="w-3 h-3 text-yellow-400" />}
                  </div>
                  <div className="flex gap-1.5 mt-0.5">
                    <Badge variant="outline" className="text-[10px]">{typeLabel(gang.type)}</Badge>
                    <Badge variant="secondary" className="text-[10px]">مستوى {gang.level}</Badge>
                  </div>
                </div>
              </div>
              <div className="text-left text-xs text-muted-foreground">
                <div className="flex items-center gap-1"><Users className="w-3 h-3" /> {gang.memberCount}</div>
                <div className="flex items-center gap-1 mt-0.5"><Star className="w-3 h-3" /> {gang.xp} XP</div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Gang detail modal-like card */}
      {view === "detail" && gangDetail && (
        <Card className="border-primary/30 bg-card/80">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {(gangDetail as any).imageUrl
                  ? <img src={(gangDetail as any).imageUrl} alt="" className="w-10 h-10 rounded-full object-cover border border-border/40 shrink-0" />
                  : typeIcon((gangDetail as any).type)
                }
                <span className="font-black text-lg">{(gangDetail as any).name}</span>
                <Badge variant="secondary">مستوى {(gangDetail as any).level}</Badge>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setView("list")}>✕</Button>
            </div>
            <div className="text-xs text-muted-foreground space-y-1">
              <div>XP: {(gangDetail as any).xp} / المستوى التالي: {((gangDetail as any).level * 500)} XP</div>
              <div className="w-full bg-muted/30 rounded-full h-1.5 mt-1">
                <div
                  className="bg-primary h-1.5 rounded-full transition-all"
                  style={{ width: `${Math.min(100, ((gangDetail as any).xp % 500) / 5)}%` }}
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-bold text-muted-foreground mb-1">الأعضاء ({(gangDetail as any).members?.length})</div>
              {((gangDetail as any).members ?? []).map((m: any) => (
                <div key={m.playerId} className="flex items-center justify-between text-sm py-1 border-b border-border/20 last:border-0">
                  <span className="flex items-center gap-1.5">
                    {m.role === "leader" && <Crown className="w-3 h-3 text-yellow-400" />}
                    {m.username}
                  </span>
                  <Badge variant="outline" className="text-[10px]">{m.role === "leader" ? "القائد" : "عضو"}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

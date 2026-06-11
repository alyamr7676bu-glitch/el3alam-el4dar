import { useState, useEffect, useRef } from "react";
import {
  useListPlayers, useGetMarket, useGetChatMessages, useGetCompetitions,
  useAdminGiveMoney, useAdminSetPrice, useAdminResetPlayer, useAdminSetXp,
  useAdminBroadcast, useAdminCreateCompetition, useAdminEndCompetition, useAdminDeleteCompetition,
  useAdminReplyPrivateChat, useAdminAddMarketItem, useAdminRemoveMarketItem,
  useAdminDeletePlayer, useAdminDeleteChatMessage,
  useListPlayersFull, useListPendingPlayers, useApprovePlayer, useRejectPlayer,
  adminGetPrivateChats, adminGetPlayerChat,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import {
  DollarSign, TrendingUp, RotateCcw, Star, ShieldCheck,
  MessageCircle, Trophy, Send, Users, Megaphone, MessageSquare, ChevronLeft,
  Crown, Swords, ShieldAlert, EyeOff, Gift, Trash2, Mic, MicOff,
  UserCheck, UserX, Clock, Eye,
} from "lucide-react";

interface AdminPageProps {
  adminCode: string;
  onLogout: () => void;
}

type Tab = "money" | "players" | "leaderboard" | "competitions" | "chat" | "private" | "pending";

export default function AdminPage({ adminCode, onLogout }: AdminPageProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("money");

  const { data: players, refetch: refetchPlayers } = useListPlayers({ query: { refetchInterval: 8000 } as any });
  const { data: playersFull = [], refetch: refetchPlayersFull } = useListPlayersFull({ code: adminCode }, { query: { refetchInterval: 10000 } as any });
  const { data: pendingPlayers = [], refetch: refetchPending } = useListPendingPlayers({ code: adminCode }, { query: { refetchInterval: 8000 } as any });
  const { data: market, refetch: refetchMarket } = useGetMarket({ query: { refetchInterval: 8000 } as any });
  const { data: generalChat = [], refetch: refetchChat } = useGetChatMessages({ query: { refetchInterval: 4000 } as any });
  const { data: competitions = [], refetch: refetchComps } = useGetCompetitions({ query: { refetchInterval: 6000 } as any });

  const showResult = (res: { success: boolean; message: string }) => {
    toast({ title: res.message, variant: res.success ? "default" : "destructive" });
    refetchPlayers(); refetchMarket(); refetchComps(); refetchPlayersFull(); refetchPending();
  };

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground font-sans">
      {/* Header */}
      <div className="bg-yellow-500/10 border-b border-yellow-500/30 px-4 py-3 flex items-center justify-between sticky top-0 z-20 backdrop-blur">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-yellow-400" />
          <span className="font-black text-yellow-400">لوحة تحكم المشرف</span>
        </div>
        <Button size="sm" variant="outline" onClick={onLogout} className="text-xs border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/10">
          خروج
        </Button>
      </div>

      {/* Tab bar */}
      <div className="flex overflow-x-auto border-b border-border bg-card/60 sticky top-14 z-10">
        {([
          { id: "money",        label: "المال",      icon: DollarSign   },
          { id: "players",      label: "اللاعبون",   icon: Users        },
          { id: "leaderboard",  label: "الترتيب",    icon: Crown        },
          { id: "competitions", label: "مسابقات",    icon: Trophy       },
          { id: "pending",      label: "طلبات",      icon: UserCheck    },
          { id: "private",      label: "شات خاص",    icon: MessageSquare },
          { id: "chat",         label: "الشات العام", icon: Megaphone    },
        ] as { id: Tab; label: string; icon: any }[]).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition-colors ${
              tab === id
                ? "border-yellow-400 text-yellow-400"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
            {id === "pending" && (pendingPlayers as any[]).length > 0 && (
              <span className="bg-red-500 text-white text-[9px] rounded-full w-4 h-4 flex items-center justify-center font-black">
                {(pendingPlayers as any[]).length}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="max-w-3xl mx-auto p-3 space-y-4">
        {tab === "money"        && <MoneyTab        adminCode={adminCode} players={players ?? []} market={market ?? []} showResult={showResult} refetchMarket={refetchMarket} />}
        {tab === "players"      && <PlayersTab      adminCode={adminCode} players={players ?? []} showResult={showResult} refetchPlayers={refetchPlayers} />}
        {tab === "leaderboard"  && <LeaderboardTab  players={playersFull as any[]} />}
        {tab === "competitions" && <CompetitionsTab adminCode={adminCode} players={players ?? []} competitions={competitions} showResult={showResult} refetchComps={refetchComps} />}
        {tab === "pending"      && <PendingPlayersTab adminCode={adminCode} pending={pendingPlayers as any[]} showResult={showResult} refetchPending={refetchPending} />}
        {tab === "private"      && <PrivateChatTab  adminCode={adminCode} />}
        {tab === "chat"         && <GeneralChatTab  adminCode={adminCode} messages={generalChat} refetchChat={refetchChat} />}
      </div>
    </div>
  );
}

// ── Money Tab ─────────────────────────────────────────────────────────────────
function MoneyTab({ adminCode, players, market, showResult, refetchMarket }: any) {
  const { toast } = useToast();
  const giveMoney = useAdminGiveMoney();
  const setPrice  = useAdminSetPrice();
  const setXp     = useAdminSetXp();

  const [selPlayer, setSelPlayer] = useState("");
  const [amount,    setAmount]    = useState("");
  const [selAsset,  setSelAsset]  = useState("");
  const [price,     setPrice2]    = useState("");
  const [selXp,     setSelXp]     = useState("");
  const [xpVal,     setXpVal]     = useState("");

  const err = (e: any) => toast({ title: "خطأ", description: e?.message, variant: "destructive" });

  return (
    <div className="space-y-4">
      <Card className="border-border/30 bg-card/60">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2 font-bold"><DollarSign className="w-4 h-4 text-primary" />إدارة رصيد اللاعب</div>
          {/* Player + amount row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select className="h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none" value={selPlayer} onChange={e => setSelPlayer(e.target.value)}>
              <option value="">اختر لاعباً...</option>
              {players.map((p: any) => <option key={p.id} value={p.id}>{p.username} — ${p.cash}</option>)}
            </select>
            <Input type="number" min={0} placeholder="المبلغ ($)" value={amount} onChange={e => setAmount(e.target.value)} className="h-9 text-sm" />
          </div>
          {/* Give / Take buttons */}
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white h-9"
              disabled={giveMoney.isPending || !selPlayer || !amount}
              onClick={() => giveMoney.mutate(
                { data: { code: adminCode, playerId: +selPlayer, amount: +amount } },
                { onSuccess: r => { showResult(r); setAmount(""); }, onError: err }
              )}>
              <DollarSign className="w-3.5 h-3.5 ml-1" />
              {giveMoney.isPending ? "..." : "أعطِ فلوس ＋"}
            </Button>
            <Button size="sm" className="bg-red-600 hover:bg-red-700 text-white h-9"
              disabled={giveMoney.isPending || !selPlayer || !amount}
              onClick={() => giveMoney.mutate(
                { data: { code: adminCode, playerId: +selPlayer, amount: -(+amount) } },
                { onSuccess: r => { showResult(r); setAmount(""); }, onError: err }
              )}>
              <DollarSign className="w-3.5 h-3.5 ml-1" />
              {giveMoney.isPending ? "..." : "اسحب فلوس −"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-blue-500/20 bg-card/60">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2 font-bold text-blue-400"><TrendingUp className="w-4 h-4" />تعديل أسعار السوق</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select className="h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none" value={selAsset} onChange={e => setSelAsset(e.target.value)}>
              <option value="">اختر أصلاً...</option>
              {market.map((m: any) => <option key={m.key} value={m.key}>{m.emoji} {m.name} — ${m.currentPrice}</option>)}
            </select>
            <Input type="number" placeholder="السعر الجديد ($)" value={price} onChange={e => setPrice2(e.target.value)} className="h-9 text-sm" />
            <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white h-9" disabled={setPrice.isPending || !selAsset || !price}
              onClick={() => setPrice.mutate({ data: { code: adminCode, assetKey: selAsset, price: +price } }, { onSuccess: r => { showResult(r); setPrice2(""); }, onError: err })}>
              {setPrice.isPending ? "..." : "عيّن السعر"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-green-500/20 bg-card/60">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2 font-bold text-green-400"><TrendingUp className="w-4 h-4" />إعطاء أصل للاعب (ممتلكات / عجل)</div>
          <GiveAssetUI adminCode={adminCode} players={players} market={market} showResult={showResult} />
        </CardContent>
      </Card>

      <MarketManageCard adminCode={adminCode} market={market} showResult={showResult} refetchMarket={refetchMarket} />

      <Card className="border-purple-500/20 bg-card/60">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2 font-bold text-purple-400"><Star className="w-4 h-4" />تعديل XP</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select className="h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none" value={selXp} onChange={e => setSelXp(e.target.value)}>
              <option value="">اختر لاعباً...</option>
              {players.map((p: any) => <option key={p.id} value={p.id}>{p.username} — مستوى {p.level}</option>)}
            </select>
            <Input type="number" placeholder="XP الجديد" value={xpVal} onChange={e => setXpVal(e.target.value)} className="h-9 text-sm" />
            <Button size="sm" className="bg-purple-600 hover:bg-purple-700 text-white h-9" disabled={setXp.isPending || !selXp || !xpVal}
              onClick={() => setXp.mutate({ data: { code: adminCode, playerId: +selXp, xp: +xpVal } }, { onSuccess: r => { showResult(r); setXpVal(""); }, onError: err })}>
              {setXp.isPending ? "..." : "عيّن XP"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Market Manage Card ────────────────────────────────────────────────────────
function MarketManageCard({ adminCode, market, showResult, refetchMarket }: any) {
  const { toast } = useToast();
  const addItem    = useAdminAddMarketItem();
  const removeItem = useAdminRemoveMarketItem();

  const [newKey,   setNewKey]   = useState("");
  const [newName,  setNewName]  = useState("");
  const [newEmoji, setNewEmoji] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [delAsset, setDelAsset] = useState("");

  const err = (e: any) => toast({ title: "خطأ", description: e?.message, variant: "destructive" });

  return (
    <Card className="border-orange-500/20 bg-card/60">
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center gap-2 font-bold text-orange-400">
          <TrendingUp className="w-4 h-4" />إدارة السوق (إضافة / حذف)
        </div>

        {/* Add new item */}
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground font-bold">➕ إضافة أصل جديد</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Input placeholder="مفتاح (مثال: boat)" value={newKey}   onChange={e => setNewKey(e.target.value.toLowerCase().replace(/\s/g,""))}   className="h-9 text-sm" />
            <Input placeholder="اسم الأصل"           value={newName}  onChange={e => setNewName(e.target.value)}   className="h-9 text-sm" />
            <Input placeholder="إيموجي"               value={newEmoji} onChange={e => setNewEmoji(e.target.value)}  className="h-9 text-sm" />
            <Input type="number" placeholder="السعر ($)" value={newPrice} onChange={e => setNewPrice(e.target.value)} className="h-9 text-sm" />
          </div>
          <Button size="sm" className="bg-orange-600 hover:bg-orange-700 text-white h-9 w-full"
            disabled={addItem.isPending || !newKey || !newName || !newEmoji || !newPrice}
            onClick={() => addItem.mutate(
              { data: { code: adminCode, key: newKey, name: newName, emoji: newEmoji, price: +newPrice } },
              { onSuccess: r => { showResult(r); refetchMarket(); setNewKey(""); setNewName(""); setNewEmoji(""); setNewPrice(""); }, onError: err }
            )}>
            {addItem.isPending ? "..." : "➕ أضف للسوق"}
          </Button>
        </div>

        {/* Remove item */}
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground font-bold">🗑️ حذف أصل من السوق</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select className="h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none" value={delAsset} onChange={e => setDelAsset(e.target.value)}>
              <option value="">اختر أصلاً للحذف...</option>
              {market.map((m: any) => <option key={m.key} value={m.key}>{m.emoji} {m.name}</option>)}
            </select>
            <Button size="sm" className="bg-red-700 hover:bg-red-800 text-white h-9"
              disabled={removeItem.isPending || !delAsset}
              onClick={() => removeItem.mutate(
                { data: { code: adminCode, assetKey: delAsset } },
                { onSuccess: r => { showResult(r); refetchMarket(); setDelAsset(""); }, onError: err }
              )}>
              {removeItem.isPending ? "..." : "🗑️ احذف من السوق"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Give Asset UI ─────────────────────────────────────────────────────────────
function GiveAssetUI({ adminCode, players, market, showResult }: any) {
  const { toast } = useToast();
  const [selPlayer, setSelPlayer] = useState("");
  const [selAsset,  setSelAsset]  = useState("");
  const [qty,       setQty]       = useState("");
  const [loading,   setLoading]   = useState(false);

  const err = (e: any) => toast({ title: "خطأ", description: e?.message, variant: "destructive" });

  const handleGive = async () => {
    if (!selPlayer || !selAsset || !qty) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/give-asset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: adminCode, playerId: +selPlayer, assetKey: selAsset, quantity: +qty }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: data.message });
        setSelPlayer(""); setSelAsset(""); setQty("");
        showResult(data);
      } else {
        toast({ title: data.message, variant: "destructive" });
      }
    } catch (e) { err(e); }
    setLoading(false);
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none" value={selPlayer} onChange={e => setSelPlayer(e.target.value)}>
          <option value="">اختر لاعباً...</option>
          {players.map((p: any) => <option key={p.id} value={p.id}>{p.username}</option>)}
        </select>
        <select className="h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none" value={selAsset} onChange={e => setSelAsset(e.target.value)}>
          <option value="">اختر أصلاً...</option>
          {market.map((m: any) => <option key={m.key} value={m.key}>{m.emoji} {m.name}</option>)}
        </select>
        <Input type="number" min={1} placeholder="الكمية" value={qty} onChange={e => setQty(e.target.value)} className="h-9 text-sm" />
      </div>
      <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white h-9 w-full"
        disabled={loading || !selPlayer || !selAsset || !qty}
        onClick={handleGive}>
        <Gift className="w-3.5 h-3.5 ml-1" />
        {loading ? "..." : "أعطِ الأصل"}
      </Button>
    </div>
  );
}

// ── Players Tab ───────────────────────────────────────────────────────────────
function PlayersTab({ adminCode, players, showResult, refetchPlayers }: any) {
  const { toast } = useToast();
  const reset = useAdminResetPlayer();
  const delPlayer = useAdminDeletePlayer();
  const err = (e: any) => toast({ title: "خطأ", description: e?.message, variant: "destructive" });

  return (
    <Card className="border-border/50 bg-card/50">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center gap-2 font-bold"><Users className="w-4 h-4" />قائمة اللاعبين</div>
        <div className="space-y-2">
          {players.length ? players.map((p: any) => (
            <div key={p.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border/40 bg-background/30">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm truncate">{p.username}</span>
                  <Badge variant="outline" className="text-[10px] px-1">مستوى {p.level}</Badge>
                  <Badge variant="outline" className="text-[10px] px-1">{p.job}</Badge>
                  {p.hasHacker && <Badge className="text-[10px] px-1 bg-purple-500/20 text-purple-300 border-purple-500/30">هكر</Badge>}
                  {p.protectionUntil && new Date(p.protectionUntil) > new Date() && <Badge className="text-[10px] px-1 bg-blue-500/20 text-blue-300 border-blue-500/30">محمي</Badge>}
                </div>
                <div className="flex gap-3 mt-1 text-xs text-muted-foreground font-mono">
                  <span>كاش: <span className="text-green-400">${p.cash}</span></span>
                  <span>بنك: <span className="text-blue-400">${p.bankBalance}</span></span>
                  <span>XP: <span className="text-purple-400">{p.xp}</span></span>
                  {p.bankPassword && <span>باسورد: <span className="text-yellow-400">{p.bankPassword}</span></span>}
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <Button size="sm" variant="destructive" className="text-[10px] shrink-0 h-7 px-2" disabled={reset.isPending}
                  onClick={() => reset.mutate({ data: { code: adminCode, playerId: p.id } }, { onSuccess: showResult, onError: err })}>
                  إعادة تعيين
                </Button>
                <Button size="sm" variant="ghost" className="text-red-500 hover:bg-red-500/10 text-[10px] h-7 px-2" disabled={delPlayer.isPending}
                  onClick={() => {
                    if (!confirm(`هل أنت متأكد من حذف حساب ${p.username} نهائياً؟`)) return;
                    delPlayer.mutate({ data: { code: adminCode, playerId: p.id } }, { onSuccess: r => { showResult(r); refetchPlayers(); }, onError: err });
                  }}>
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            </div>
          )) : <p className="text-sm text-muted-foreground text-center py-4">لا يوجد لاعبون</p>}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Competitions Tab ──────────────────────────────────────────────────────────
function CompetitionsTab({ adminCode, players, competitions, showResult, refetchComps }: any) {
  const { toast } = useToast();
  const create = useAdminCreateCompetition();
  const end    = useAdminEndCompetition();
  const del    = useAdminDeleteCompetition();
  const err = (e: any) => toast({ title: "خطأ", description: e?.message, variant: "destructive" });

  const [title, setTitle]       = useState("");
  const [desc,  setDesc]        = useState("");
  const [prize, setPrize]       = useState("");
  const [winner, setWinner]     = useState<Record<number, string>>({});

  const handleCreate = () => {
    if (!title.trim() || !desc.trim() || !prize) return;
    create.mutate(
      { data: { code: adminCode, title: title.trim(), description: desc.trim(), prize: +prize } },
      { onSuccess: () => { toast({ title: "تم إنشاء المسابقة!" }); setTitle(""); setDesc(""); setPrize(""); refetchComps(); }, onError: err }
    );
  };

  const handleEnd = (compId: number) => {
    const wId = winner[compId];
    if (!wId) { toast({ title: "اختر الفائز أولاً", variant: "destructive" }); return; }
    end.mutate(
      { data: { code: adminCode, competitionId: compId, winnerId: +wId } },
      { onSuccess: r => { showResult(r); refetchComps(); }, onError: err }
    );
  };

  return (
    <div className="space-y-4">
      {/* Create form */}
      <Card className="border-yellow-500/20 bg-card/60">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2 font-bold text-yellow-400"><Trophy className="w-4 h-4" />إنشاء مسابقة</div>
          <Input placeholder="عنوان المسابقة" value={title} onChange={e => setTitle(e.target.value)} className="h-9 text-sm" />
          <Textarea placeholder="وصف المسابقة والشروط..." value={desc} onChange={e => setDesc(e.target.value)} className="text-sm resize-none" rows={3} />
          <div className="flex gap-2">
            <Input type="number" placeholder="الجائزة ($)" value={prize} onChange={e => setPrize(e.target.value)} className="h-9 text-sm flex-1" />
            <Button size="sm" className="bg-yellow-500 hover:bg-yellow-600 text-black h-9 shrink-0" disabled={create.isPending || !title.trim() || !desc.trim() || !prize} onClick={handleCreate}>
              {create.isPending ? "..." : "أنشئ المسابقة"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Competition list */}
      <div className="space-y-3">
        {competitions.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-6">لا توجد مسابقات حتى الآن</p>
        )}
        {competitions.map((c: any) => (
          <Card key={c.id} className={`border-border/40 ${c.status === "active" ? "bg-yellow-500/5 border-yellow-500/20" : "bg-card/30 opacity-70"}`}>
            <CardContent className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{c.title}</span>
                    <Badge className={`text-[10px] px-1.5 ${c.status === "active" ? "bg-green-500/20 text-green-400 border-green-500/30" : "bg-muted text-muted-foreground"}`}>
                      {c.status === "active" ? "نشطة" : "منتهية"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 whitespace-pre-line">{c.description}</p>
                  <p className="text-xs font-mono mt-1">💰 الجائزة: <span className="text-green-400">${c.prize}</span></p>
                  {c.winnerUsername && <p className="text-xs mt-0.5">🏆 الفائز: <span className="text-yellow-400 font-bold">{c.winnerUsername}</span></p>}
                </div>
                <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 h-7 px-2 text-xs shrink-0" onClick={() => del.mutate({ data: { code: adminCode, competitionId: c.id } }, { onSuccess: () => { toast({ title: "تم الحذف" }); refetchComps(); }, onError: err })}>
                  حذف
                </Button>
              </div>
              {c.status === "active" && (
                <div className="flex gap-2 pt-1">
                  <select className="flex-1 h-8 rounded-md border border-input bg-background px-2 text-xs focus:outline-none"
                    value={winner[c.id] ?? ""} onChange={e => setWinner(w => ({ ...w, [c.id]: e.target.value }))}>
                    <option value="">اختر الفائز...</option>
                    {players.map((p: any) => <option key={p.id} value={p.id}>{p.username}</option>)}
                  </select>
                  <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white h-8 px-3 text-xs" disabled={end.isPending} onClick={() => handleEnd(c.id)}>
                    🏆 أنهِ المسابقة
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ── Private Chat Tab ──────────────────────────────────────────────────────────
function PrivateChatTab({ adminCode }: { adminCode: string }) {
  const { toast } = useToast();
  const [conversations, setConversations] = useState<any[]>([]);
  const [openPlayer, setOpenPlayer]       = useState<number | null>(null);
  const [openName,   setOpenName]         = useState("");
  const [messages,   setMessages]         = useState<any[]>([]);
  const [replyText,  setReplyText]        = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const reply = useAdminReplyPrivateChat();

  const loadConvos = async () => {
    const res = await adminGetPrivateChats({ code: adminCode });
    setConversations(res);
  };

  const openConvo = async (playerId: number, username: string) => {
    setOpenPlayer(playerId);
    setOpenName(username);
    const msgs = await adminGetPlayerChat({ code: adminCode, playerId });
    setMessages(msgs);
    await loadConvos(); // refresh unread counts
  };

  useEffect(() => { loadConvos(); const id = setInterval(loadConvos, 5000); return () => clearInterval(id); }, []);
  useEffect(() => { if (openPlayer) { const id = setInterval(() => openConvo(openPlayer, openName), 5000); return () => clearInterval(id); } return undefined; }, [openPlayer]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const handleReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !openPlayer) return;
    reply.mutate(
      { data: { code: adminCode, playerId: openPlayer, message: replyText.trim() } },
      { onSuccess: (msg) => { setMessages(m => [...m, msg]); setReplyText(""); }, onError: (e: any) => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  const fmt = (iso: string) => new Date(iso).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit", hour12: false });

  if (openPlayer) {
    return (
      <div className="flex flex-col h-[calc(100vh-10rem)]">
        <button onClick={() => setOpenPlayer(null)} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ChevronLeft className="w-4 h-4" />
          رجوع إلى قائمة المحادثات
        </button>
        <div className="flex items-center gap-2 mb-3 px-1">
          <MessageSquare className="w-4 h-4 text-yellow-400" />
          <span className="font-bold">{openName}</span>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1 pb-2">
          {messages.map((m: any) => (
            <div key={m.id} className={`flex gap-2 items-end ${m.fromAdmin ? "flex-row-reverse" : "flex-row"}`}>
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${m.fromAdmin ? "bg-yellow-500/20 text-yellow-400" : "bg-muted text-muted-foreground"}`}>
                {m.fromAdmin ? "م" : m.username[0]?.toUpperCase()}
              </div>
              <div className={`max-w-[75%] flex flex-col gap-0.5 ${m.fromAdmin ? "items-end" : "items-start"}`}>
                <div className={`px-3 py-1.5 rounded-xl text-sm ${m.fromAdmin ? "bg-yellow-500/20 text-yellow-100 rounded-bl-xl rounded-br-sm" : "bg-card border border-border/50 rounded-br-xl rounded-bl-sm"}`}>
                  {m.message}
                </div>
                <span className="text-[9px] text-muted-foreground/60 px-1">{fmt(m.createdAt)}</span>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={handleReply} className="flex gap-2 pt-2 border-t border-border">
          <Input value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="ردّ على اللاعب..." className="flex-1 h-10 text-sm" disabled={reply.isPending} autoComplete="off" />
          <Button type="submit" size="sm" className="h-10 w-10 p-0 bg-yellow-500 hover:bg-yellow-600 text-black" disabled={reply.isPending || !replyText.trim()}>
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 mb-3">
        <MessageSquare className="w-4 h-4 text-yellow-400" />
        <span className="font-bold">المحادثات الخاصة</span>
      </div>
      {conversations.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-8">لا توجد محادثات بعد</p>
      )}
      {conversations.map((c: any) => (
        <button key={c.playerId} onClick={() => openConvo(c.playerId, c.username)}
          className="w-full flex items-center gap-3 p-3 rounded-lg border border-border/40 bg-card/40 hover:bg-card/80 transition-colors text-right">
          <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center font-black text-sm shrink-0">
            {c.username[0]?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm">{c.username}</span>
              {c.unread > 0 && <Badge className="text-[10px] px-1.5 bg-yellow-500 text-black border-0">{c.unread} جديد</Badge>}
            </div>
            <p className="text-xs text-muted-foreground truncate mt-0.5">{c.lastMessage}</p>
          </div>
          <ChevronLeft className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>
      ))}
    </div>
  );
}

// ── Leaderboard Tab (admin – shows real balances via /admin/players-full) ─────
function LeaderboardTab({ players }: any) {
  const sortedPlayers = [...players].sort((a: any, b: any) =>
    (b.cash + b.bankBalance) - (a.cash + a.bankBalance)
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 mb-3">
        <Crown className="w-4 h-4 text-yellow-400" />
        <span className="font-bold">قائمة أغنياء المدينة</span>
        <Badge variant="secondary" className="text-[10px] mr-auto flex items-center gap-1">
          <Eye className="w-3 h-3" /> أرصدة حقيقية
        </Badge>
      </div>
      {sortedPlayers.map((player: any, idx: number) => (
        <Card key={player.id} className="bg-card/50 border-border/50 overflow-hidden">
          <div className="flex items-center p-3">
            <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center font-black text-lg text-muted-foreground border-r border-border/50">
              #{idx + 1}
            </div>
            <div className="flex-1 px-3">
              <div className="flex items-center gap-2 mb-1">
                <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${player.isOnline ? "bg-green-400" : "bg-gray-600"}`} title={player.isOnline ? "أونلاين" : "أوفلاين"} />
                <span className="font-bold text-sm">{player.username}</span>
                {player.hasHacker && <Swords className="w-3.5 h-3.5 text-purple-500" />}
                {player.protectionUntil && new Date(player.protectionUntil) > new Date() && (
                  <ShieldAlert className="w-3.5 h-3.5 text-blue-500" />
                )}
                {player.gangName && (
                  <Badge variant="outline" className="text-[9px] px-1">{player.gangName}</Badge>
                )}
              </div>
              <div className="flex gap-2 text-xs flex-wrap">
                <Badge variant="outline" className="text-muted-foreground text-[10px] px-1">مستوى {player.level}</Badge>
                {!player.loanRepaid && (
                  <Badge variant="destructive" className="text-[10px] px-1">قرض غير مسدد</Badge>
                )}
              </div>
            </div>
            <div className="text-left font-mono space-y-0.5">
              <div className="text-green-500 font-bold text-sm">${Math.round(player.cash + player.bankBalance)}</div>
              <div className="text-[10px] text-muted-foreground">نقدي: ${Math.round(player.cash)}</div>
              <div className="text-[10px] text-blue-400">بنك: ${Math.round(player.bankBalance)}</div>
            </div>
          </div>
        </Card>
      ))}
      {!sortedPlayers.length && (
        <p className="text-sm text-muted-foreground text-center py-8">لا يوجد لاعبين حتى الآن</p>
      )}
    </div>
  );
}

// ── Pending Players Tab ────────────────────────────────────────────────────────
function PendingPlayersTab({ adminCode, pending, showResult, refetchPending }: any) {
  const { toast } = useToast();
  const approvePlayer = useApprovePlayer();
  const rejectPlayer = useRejectPlayer();

  const handleApprove = (pendingId: number) => {
    approvePlayer.mutate(
      { data: { code: adminCode, pendingId } },
      { onSuccess: r => { showResult(r); refetchPending(); }, onError: () => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  const handleReject = (pendingId: number, username: string) => {
    if (!confirm(`هل أنت متأكد من رفض طلب "${username}"؟`)) return;
    rejectPlayer.mutate(
      { data: { code: adminCode, pendingId } },
      { onSuccess: r => { showResult(r); refetchPending(); }, onError: () => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 mb-3">
        <UserCheck className="w-4 h-4 text-yellow-400" />
        <span className="font-bold">طلبات إنشاء الحساب</span>
        <Badge variant={pending.length > 0 ? "destructive" : "secondary"} className="text-[10px] mr-auto">
          {pending.length} طلب معلق
        </Badge>
      </div>

      {pending.length === 0 && (
        <Card className="border-border/30 bg-card/60">
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            <UserCheck className="w-8 h-8 mx-auto mb-2 text-green-400 opacity-60" />
            لا توجد طلبات معلقة حالياً
          </CardContent>
        </Card>
      )}

      {pending.map((p: any) => (
        <Card key={p.id} className="border-yellow-500/20 bg-yellow-900/5">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-sm">{p.username}</div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                  <Clock className="w-3 h-3" />
                  {new Date(p.requestedAt).toLocaleString("ar", { dateStyle: "short", timeStyle: "short" })}
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="bg-green-600 hover:bg-green-700 text-white h-8 px-3 text-xs"
                  onClick={() => handleApprove(p.id)}
                  disabled={approvePlayer.isPending || rejectPlayer.isPending}
                >
                  <UserCheck className="w-3.5 h-3.5 ml-1" />
                  قبول
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-red-500/50 text-red-400 hover:bg-red-900/10 h-8 px-3 text-xs"
                  onClick={() => handleReject(p.id, p.username)}
                  disabled={approvePlayer.isPending || rejectPlayer.isPending}
                >
                  <UserX className="w-3.5 h-3.5 ml-1" />
                  رفض
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function GeneralChatTab({ adminCode, messages, refetchChat }: any) {
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const broadcast = useAdminBroadcast();
  const delMessage = useAdminDeleteChatMessage();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    const trimmedAudio = audioUrl.trim();
    if (!trimmed && !trimmedAudio) return;
    broadcast.mutate(
      { data: { code: adminCode, message: trimmed, audioUrl: trimmedAudio } },
      { onSuccess: () => { setText(""); setAudioUrl(""); refetchChat(); }, onError: (e: any) => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  const handleDelete = (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذه الرسالة؟")) return;
    delMessage.mutate(
      { data: { code: adminCode, messageId: id } },
      { onSuccess: () => refetchChat(), onError: (e: any) => toast({ title: "خطأ", variant: "destructive" }) }
    );
  };

  const fmt = (iso: string) => new Date(iso).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)]">
      <div className="flex items-center gap-2 mb-3">
        <Megaphone className="w-4 h-4 text-yellow-400" />
        <span className="font-bold">الشات العام</span>
        <span className="text-xs text-muted-foreground font-mono mr-auto">{messages.length} رسالة</span>
      </div>
      <div className="flex-1 overflow-y-auto space-y-1 pb-2">
        {messages.map((m: any) => {
          const isAdmin = m.playerId === 0;
          return (
            <div key={m.id} className={`flex gap-2 items-end ${isAdmin ? "flex-row-reverse" : "flex-row"}`}>
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${isAdmin ? "bg-yellow-500/20 text-yellow-400" : "bg-muted text-muted-foreground"}`}>
                {isAdmin ? "م" : m.username[0]?.toUpperCase()}
              </div>
              <div className={`max-w-[75%] flex flex-col gap-0.5 ${isAdmin ? "items-end" : "items-start"}`}>
                {!isAdmin && <span className="text-[10px] text-muted-foreground px-1">{m.username}</span>}
                <div className={`px-3 py-1.5 rounded-xl text-sm whitespace-pre-line ${isAdmin ? "bg-yellow-500/20 text-yellow-100 rounded-bl-xl rounded-br-sm" : "bg-card border border-border/50 rounded-br-xl rounded-bl-sm"}`}>
                  {m.message}
                  {m.audioUrl && (
                    <audio src={m.audioUrl} controls className="w-40 mt-1 block" />
                  )}
                  {m.imageUrl && (
                    <img src={m.imageUrl} alt="" className="max-w-[200px] max-h-[160px] rounded-lg mt-1 object-cover" />
                  )}
                </div>
                <span className="text-[9px] text-muted-foreground/60 px-1">{fmt(m.createdAt)}</span>
              </div>
              <button onClick={() => handleDelete(m.id)} className="text-red-500 hover:text-red-400 shrink-0 opacity-0 hover:opacity-100 transition-opacity" title="حذف الرسالة">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={handleSend} className="flex flex-col gap-2 pt-2 border-t border-border">
        {audioUrl && (
          <div className="flex items-center gap-2 bg-muted/50 rounded-md px-2 py-1 text-xs">
            <span className="text-muted-foreground">🎤 مرفق صوتي</span>
            <button type="button" onClick={() => setAudioUrl("")} className="text-red-500 hover:text-red-400 ml-auto">إلغاء</button>
          </div>
        )}
        <div className="flex gap-2">
          <Input value={text} onChange={e => setText(e.target.value)} placeholder="اكتب رسالة كمشرف..." maxLength={500} className="flex-1 h-10 text-sm" disabled={broadcast.isPending} autoComplete="off" />
          <Input value={audioUrl} onChange={e => setAudioUrl(e.target.value)} placeholder="رابط صوت..." className="h-10 text-sm w-40" disabled={broadcast.isPending} autoComplete="off" />
          <Button type="submit" size="sm" className="h-10 w-10 p-0 bg-yellow-500 hover:bg-yellow-600 text-black" disabled={broadcast.isPending || (!text.trim() && !audioUrl.trim())}>
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}

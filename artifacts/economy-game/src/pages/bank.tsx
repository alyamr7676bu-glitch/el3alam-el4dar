import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { 
  useGetPlayer,
  getGetPlayerQueryKey,
  useBankOpen,
  useBankDeposit,
  useBankWithdraw
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Landmark, ArrowDownToLine, ArrowUpFromLine, LockKeyhole } from "lucide-react";

export default function BankPage() {
  const { playerId } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: player, isLoading } = useGetPlayer(playerId!, {
    query: { enabled: !!playerId, queryKey: getGetPlayerQueryKey(playerId!) }
  });

  const openMutation     = useBankOpen();
  const depositMutation  = useBankDeposit();
  const withdrawMutation = useBankWithdraw();

  const [amount, setAmount] = useState("");
  const [password, setPassword] = useState("");

  const refresh = () => queryClient.invalidateQueries({ queryKey: getGetPlayerQueryKey(playerId!) });

  const handleOpen = () => {
    if (!password.trim() || password.trim().length < 3) {
      toast({ title: "يجب تحديد باسورد للبنك (أقل 3 أحرف)", variant: "destructive" });
      return;
    }
    openMutation.mutate(
      { data: { playerId: playerId!, password: password.trim() } as any },
      {
        onSuccess: (res) => { refresh(); toast({ title: res.message }); setPassword(""); },
        onError: (err: any) => toast({ title: "خطأ", description: err.message, variant: "destructive" })
      }
    );
  };

  const handleDeposit = () => {
    if (!amount) return;
    depositMutation.mutate({ data: { playerId: playerId!, amount: parseInt(amount) } }, {
      onSuccess: (res) => { refresh(); toast({ title: res.message }); setAmount(""); },
      onError: (err: any) => toast({ title: "خطأ", description: err.message, variant: "destructive" })
    });
  };

  const handleWithdraw = () => {
    if (!amount) return;
    withdrawMutation.mutate({ data: { playerId: playerId!, amount: parseInt(amount) } }, {
      onSuccess: (res) => { refresh(); toast({ title: res.message }); setAmount(""); },
      onError: (err: any) => toast({ title: "خطأ", description: err.message, variant: "destructive" })
    });
  };

  if (isLoading || !player) {
    return <Skeleton className="h-96 w-full max-w-2xl mx-auto" />;
  }

  // ── No bank account yet ────────────────────────────────────────────────────
  if (!player.hasBankAccount) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-500 pt-10">
        <Card className="border-border shadow-2xl bg-card">
          <CardHeader className="text-center pb-6">
            <div className="mx-auto w-16 h-16 bg-yellow-500/10 flex items-center justify-center rounded-2xl mb-4 border border-yellow-500/20">
              <LockKeyhole className="w-8 h-8 text-yellow-400" />
            </div>
            <CardTitle className="text-3xl font-black">البنك المركزي</CardTitle>
            <CardDescription>لا يوجد لديك حساب بنكي بعد.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-5 text-center space-y-1">
              <p className="text-4xl font-black text-yellow-400">$50</p>
              <p className="text-sm text-muted-foreground">رسوم فتح الحساب البنكي — مرة واحدة فقط</p>
            </div>
            <ul className="text-sm text-muted-foreground space-y-1.5 text-right pr-2">
              <li>✅ إيداع وسحب بضغطة زر</li>
              <li>✅ أموالك في البنك محمية من السرقة</li>
              <li>⚠️ رسوم كل عملية: <strong>$10</strong></li>
              <li>⚠️ الحد الأقصى للبنك: <strong>$1,000</strong></li>
              <li>🔐 يجب تحديد باسورد للبنك</li>
            </ul>
            <div className="text-center text-sm text-muted-foreground">
              رصيدك الحالي: <span className="font-mono text-green-400 font-bold">${player.cash}</span>
            </div>
            <Input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="باسورد البنك (أقل 3 أحرف)"
              className="h-11 text-base bg-background/50"
              autoComplete="new-password"
              maxLength={20}
            />
            <Button
              className="w-full h-12 text-base gap-2 bg-yellow-500 hover:bg-yellow-600 text-black font-bold"
              onClick={handleOpen}
              disabled={openMutation.isPending || player.cash < 50 || !password.trim()}
            >
              <Landmark className="w-5 h-5" />
              {openMutation.isPending
                ? "جاري الفتح..."
                : player.cash < 50
                  ? "رصيد غير كافٍ (تحتاج $50)"
                  : "افتح حسابك البنكي — $50"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Has bank account ───────────────────────────────────────────────────────
  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in duration-500 pt-10">
      <Card className="border-border shadow-2xl bg-card">
        <CardHeader className="text-center pb-8">
          <div className="mx-auto w-16 h-16 bg-blue-500/10 flex items-center justify-center rounded-2xl mb-4 border border-blue-500/20">
            <Landmark className="w-8 h-8 text-blue-500" />
          </div>
          <CardTitle className="text-3xl font-black">البنك المركزي</CardTitle>
          <CardDescription>أموالك في أمان... طالما تدفع الضرائب.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-8">
          <div className="grid grid-cols-2 gap-4 text-center">
            <div className="p-4 bg-background rounded-lg border border-border">
              <p className="text-muted-foreground text-sm mb-1">الرصيد البنكي</p>
              <p className="text-3xl font-bold text-blue-500">${player.bankBalance}</p>
            </div>
            <div className="p-4 bg-background rounded-lg border border-border">
              <p className="text-muted-foreground text-sm mb-1">الكاش المتاح</p>
              <p className="text-3xl font-bold text-green-500">${player.cash}</p>
            </div>
          </div>

          <div className="bg-muted/50 p-4 rounded-lg text-sm text-muted-foreground text-center border border-border/50">
            <p>رسوم الإيداع والسحب: <strong>$10</strong> ثابتة لكل عملية.</p>
            <p>الحد الأقصى للرصيد البنكي: <strong>$1,000</strong>.</p>
          </div>

          <Input
            type="number"
            placeholder="أدخل المبلغ..."
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-12 text-lg text-center font-mono bg-background"
          />

          <div className="grid grid-cols-2 gap-4">
            <Button
              className="h-12 text-lg gap-2"
              onClick={handleDeposit}
              disabled={depositMutation.isPending || !amount}
            >
              <ArrowDownToLine className="w-5 h-5" />
              إيداع
            </Button>
            <Button
              variant="secondary"
              className="h-12 text-lg gap-2"
              onClick={handleWithdraw}
              disabled={withdrawMutation.isPending || !amount}
            >
              <ArrowUpFromLine className="w-5 h-5" />
              سحب
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  useGetPlayer,
  getGetPlayerQueryKey,
  useBankOpen,
  useBankDeposit,
  useBankWithdraw,
  useBankLoan,
  useBankRepayLoan,
  useBankChangePassword,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Landmark, ArrowDownToLine, ArrowUpFromLine, LockKeyhole, KeyRound, Receipt, Wallet } from "lucide-react";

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
  const loanMutation     = useBankLoan();
  const repayMutation    = useBankRepayLoan();
  const changePwMutation = useBankChangePassword();

  const [amount, setAmount] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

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

  const handleLoan = () => {
    const loanAmount = parseInt(amount);
    if (!loanAmount || loanAmount <= 0) return;
    loanMutation.mutate({ data: { playerId: playerId!, amount: loanAmount } }, {
      onSuccess: (res) => { refresh(); toast({ title: res.message }); setAmount(""); },
      onError: (err: any) => toast({ title: "خطأ", description: err.message, variant: "destructive" })
    });
  };

  const handleRepay = () => {
    repayMutation.mutate({ data: { playerId: playerId! } }, {
      onSuccess: (res) => { refresh(); toast({ title: res.message }); },
      onError: (err: any) => toast({ title: "خطأ", description: err.message, variant: "destructive" })
    });
  };

  const handleChangePassword = () => {
    if (!newPassword.trim() || newPassword.trim().length < 3) {
      toast({ title: "الباسورد أقل من 3 أحرف", variant: "destructive" });
      return;
    }
    changePwMutation.mutate(
      { data: { playerId: playerId!, newPassword: newPassword.trim() } },
      {
        onSuccess: (res) => { refresh(); toast({ title: res.message }); setNewPassword(""); },
        onError: (err: any) => toast({ title: "خطأ", description: err.message, variant: "destructive" })
      }
    );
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

      {/* Loan section */}
      <Card className="border-border shadow-2xl bg-card">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto w-12 h-12 bg-green-500/10 flex items-center justify-center rounded-xl mb-3 border border-green-500/20">
            <Wallet className="w-6 h-6 text-green-400" />
          </div>
          <CardTitle className="text-xl font-black">قرض بنكي</CardTitle>
          <CardDescription>اقترض بحذر — السداد بتكلفة 25% بعد 2 أيام</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {player.loanAmount && player.loanAmount > 0 && !player.loanRepaid ? (
            <div className="space-y-3">
              <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-center space-y-1">
                <p className="text-2xl font-black text-red-400">${player.loanAmount}</p>
                <p className="text-sm text-muted-foreground">مبلغ القرض (السداد: ${Math.round(player.loanAmount * 1.25)})</p>
                {player.loanTakenAt && (
                  <p className="text-xs text-muted-foreground">المدة: {new Date(player.loanTakenAt).toLocaleDateString("ar-EG")}</p>
                )}
                {player.hasLoanPenalty && (
                  <p className="text-xs text-red-400 font-bold">تحذير: التداول معطل حتى السداد! يمكنك فقط السحب من البنك.</p>
                )}
              </div>
              <Button
                className="w-full h-12 text-base gap-2 bg-green-600 hover:bg-green-700 text-white"
                onClick={handleRepay}
                disabled={repayMutation.isPending}
              >
                <Receipt className="w-5 h-5" />
                {repayMutation.isPending ? "جاري..." : `سدد القرض ($${Math.round(player.loanAmount * 1.25)})`}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 text-center">
                <p className="text-sm text-muted-foreground">الحد الأقصى للقرض: <strong>$1000</strong></p>
              </div>
              <Input
                type="number"
                placeholder="المبلغ..."
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 text-lg text-center font-mono bg-background"
              />
              <Button
                className="w-full h-12 text-base gap-2 bg-green-600 hover:bg-green-700 text-white"
                onClick={handleLoan}
                disabled={loanMutation.isPending || !amount}
              >
                <Wallet className="w-5 h-5" />
                {loanMutation.isPending ? "جاري..." : "اقترض قرض"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Change password */}
      <Card className="border-border shadow-2xl bg-card">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto w-12 h-12 bg-orange-500/10 flex items-center justify-center rounded-xl mb-3 border border-orange-500/20">
            <KeyRound className="w-6 h-6 text-orange-400" />
          </div>
          <CardTitle className="text-xl font-black">تغيير باسورد البنك</CardTitle>
          <CardDescription>تكلفة $100 للتغيير</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="باسورد جديد (أقل 3 أحرف)"
            className="h-11 text-base bg-background/50"
            maxLength={20}
          />
          <Button
            className="w-full h-12 text-base gap-2 bg-orange-500 hover:bg-orange-600 text-black font-bold"
            onClick={handleChangePassword}
            disabled={changePwMutation.isPending || !newPassword.trim()}
          >
            <KeyRound className="w-5 h-5" />
            {changePwMutation.isPending ? "جاري..." : "تغيير الباسورد — $100"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

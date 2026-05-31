import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useRegisterPlayer, useLoginPlayer, useAdminLogin } from "@workspace/api-client-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Skull, ShieldCheck, UserPlus, LogIn } from "lucide-react";

interface JoinPageProps {
  onAdminLogin: (code: string) => void;
}

type Mode = "register" | "login" | "admin";

export default function JoinPage({ onAdminLogin }: JoinPageProps) {
  const [mode,     setMode]     = useState<Mode>("register");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code,     setCode]     = useState("");
  const [, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();

  const registerMutation = useRegisterPlayer();
  const loginMutation    = useLoginPlayer();
  const adminMutation    = useAdminLogin();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === "admin") {
      if (!code.trim()) return;
      adminMutation.mutate(
        { data: { code: code.trim() } },
        {
          onSuccess: (res) => {
            if (res.success) { onAdminLogin(code.trim()); }
            else { toast({ title: "كود خاطئ", description: res.message, variant: "destructive" }); }
          },
          onError: () => toast({ title: "خطأ في الاتصال", variant: "destructive" }),
        }
      );
      return;
    }

    if (!username.trim() || !password.trim()) return;

    if (mode === "register") {
      registerMutation.mutate(
        { data: { username: username.trim(), password: password.trim() } },
        {
          onSuccess: (res) => {
            if (res.success && res.player) {
              toast({ title: "تم إنشاء الحساب! 🎉" });
              login(res.player.id);
              setLocation("/game");
            } else {
              toast({ title: res.message ?? "خطأ", variant: "destructive" });
            }
          },
          onError: () => toast({ title: "خطأ في الاتصال", variant: "destructive" }),
        }
      );
    } else {
      loginMutation.mutate(
        { data: { username: username.trim(), password: password.trim() } },
        {
          onSuccess: (res) => {
            if (res.success && res.player) {
              toast({ title: `مرحباً ${res.player.username}!` });
              login(res.player.id);
              setLocation("/game");
            } else {
              toast({ title: res.message ?? "خطأ في تسجيل الدخول", variant: "destructive" });
            }
          },
          onError: () => toast({ title: "خطأ في الاتصال", variant: "destructive" }),
        }
      );
    }
  };

  const isPending = mode === "admin"
    ? adminMutation.isPending
    : mode === "register" ? registerMutation.isPending : loginMutation.isPending;

  const canSubmit = mode === "admin"
    ? !!code.trim()
    : !!username.trim() && password.trim().length >= (mode === "register" ? 4 : 1);

  return (
    <div dir="rtl" className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-secondary/10 blur-[100px] rounded-full pointer-events-none" />

      <Card className="w-full max-w-sm relative z-10 border-border/50 bg-card/80 backdrop-blur-xl shadow-2xl">
        <CardHeader className="text-center pb-4">
          <div className={`mx-auto w-14 h-14 flex items-center justify-center rounded-2xl mb-3 border transition-colors ${
            mode === "admin"
              ? "bg-yellow-500/10 border-yellow-500/30"
              : "bg-primary/10 border-primary/20"
          }`}>
            {mode === "admin"
              ? <ShieldCheck className="w-7 h-7 text-yellow-400" />
              : <Skull className="w-7 h-7 text-primary" />
            }
          </div>
          <CardTitle className="text-3xl font-black tracking-tight">العالم الغدار</CardTitle>
          <CardDescription className="font-mono text-sm mt-1">البقاء للأغنى. ادخل السوق.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Mode tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-muted rounded-lg">
            <button type="button" onClick={() => setMode("register")}
              className={`flex items-center justify-center gap-1 py-2 rounded-md text-xs font-bold transition-colors ${
                mode === "register" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}>
              <UserPlus className="w-3.5 h-3.5" />
              حساب جديد
            </button>
            <button type="button" onClick={() => setMode("login")}
              className={`flex items-center justify-center gap-1 py-2 rounded-md text-xs font-bold transition-colors ${
                mode === "login" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}>
              <LogIn className="w-3.5 h-3.5" />
              دخول
            </button>
            <button type="button" onClick={() => setMode("admin")}
              className={`flex items-center justify-center gap-1 py-2 rounded-md text-xs font-bold transition-colors ${
                mode === "admin" ? "bg-yellow-500/20 text-yellow-400 shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}>
              <ShieldCheck className="w-3.5 h-3.5" />
              مشرف
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "admin" ? (
              <Input
                type="password"
                value={code}
                onChange={e => setCode(e.target.value)}
                placeholder="أدخل كود المشرف..."
                className="h-12 text-base bg-background/50 text-center tracking-widest"
                autoComplete="off"
                disabled={isPending}
              />
            ) : (
              <>
                <Input
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="اسم المستخدم"
                  className="h-11 text-base bg-background/50"
                  autoComplete="username"
                  disabled={isPending}
                  maxLength={20}
                />
                <div className="space-y-1">
                  <Input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder={mode === "register" ? "كلمة السر (4 أحرف على الأقل)" : "كلمة السر"}
                    className="h-11 text-base bg-background/50"
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    disabled={isPending}
                  />
                  {mode === "register" && password.length > 0 && password.length < 4 && (
                    <p className="text-xs text-destructive px-1">كلمة السر قصيرة جداً</p>
                  )}
                </div>
              </>
            )}

            <Button
              type="submit"
              className={`w-full h-12 text-base font-bold shadow-lg ${
                mode === "admin"
                  ? "bg-yellow-500 hover:bg-yellow-600 text-black shadow-yellow-500/20"
                  : "bg-primary hover:bg-primary/90 text-primary-foreground shadow-primary/20"
              }`}
              disabled={isPending || !canSubmit}
            >
              {isPending ? "جاري الدخول..." : mode === "admin"
                ? "دخول لوحة التحكم"
                : mode === "register" ? "أنشئ حسابك" : "دخول السوق"
              }
            </Button>
          </form>

          {(mode === "register" || mode === "login") && (
            <p className="text-center text-xs text-muted-foreground">
              {mode === "register"
                ? <span>لديك حساب؟{" "}<button type="button" onClick={() => setMode("login")} className="text-primary underline underline-offset-2">ادخل هنا</button></span>
                : <span>ما عندك حساب؟{" "}<button type="button" onClick={() => setMode("register")} className="text-primary underline underline-offset-2">سجّل هنا</button></span>
              }
            </p>
          )}
        </CardContent>
      </Card>

      <p className="mt-6 text-muted-foreground text-xs max-w-xs text-center">
        تنبيه: هذه اللعبة تعتمد على المكر والدهاء. لا تثق بأحد.
      </p>
    </div>
  );
}

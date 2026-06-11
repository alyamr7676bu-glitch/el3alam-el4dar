import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Home, Store, Landmark, Trophy, MessageCircle, LogOut, User, ShieldAlert, Swords, Target, Car } from "lucide-react";

const navItems = [
  { href: "/game",        label: "الرئيسية",  icon: Home          },
  { href: "/market",      label: "السوق",      icon: Store         },
  { href: "/bank",        label: "البنك",      icon: Landmark      },
  { href: "/hacker",      label: "الهاكر",     icon: ShieldAlert   },
  { href: "/gangs",       label: "العصابات",   icon: Swords        },
  { href: "/missions",    label: "المهام",     icon: Target        },
  { href: "/race",        label: "السباق",     icon: Car           },
  { href: "/leaderboard", label: "المتصدرون",  icon: Trophy        },
  { href: "/chat",        label: "الشات",      icon: MessageCircle },
  { href: "/profile",     label: "البروفايل",  icon: User          },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { logout } = useAuth();

  const handleLogout = () => {
    logout();
    window.location.href = "/";
  };

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground font-sans flex flex-col md:flex-row">

      {/* ── Desktop sidebar ── */}
      <nav className="hidden md:flex w-52 shrink-0 flex-col bg-card border-l border-border min-h-screen sticky top-0 h-screen">
        <div className="p-4 border-b border-border">
          <h1 className="text-lg font-black text-primary leading-tight">العالم الغدار</h1>
          <p className="text-muted-foreground text-xs font-mono mt-0.5">البقاء للأغنى</p>
        </div>
        <div className="flex-1 p-2 space-y-0.5 overflow-y-auto">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = location === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors ${
                  active
                    ? "bg-primary/10 text-primary font-bold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </Link>
            );
          })}
        </div>
        <div className="p-2 border-t border-border">
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 px-3 py-2.5 rounded-md text-sm text-destructive hover:bg-destructive/10 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            خروج
          </button>
        </div>
      </nav>

      {/* ── Main content ── */}
      <main className="flex-1 overflow-y-auto pb-20 md:pb-4 p-3 md:p-5">
        <div className="max-w-4xl mx-auto">
          {children}
        </div>
      </main>

      {/* ── Mobile bottom nav ── */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-card/95 backdrop-blur border-t border-border z-50">
        <div className="flex items-stretch overflow-x-auto">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = location === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex-1 min-w-[52px] flex flex-col items-center justify-center gap-1 py-2 transition-colors ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[9px] leading-none">{label}</span>
              </Link>
            );
          })}
          <button
            onClick={handleLogout}
            className="flex-1 min-w-[52px] flex flex-col items-center justify-center gap-1 py-2 text-destructive"
          >
            <LogOut className="w-5 h-5" />
            <span className="text-[9px] leading-none">خروج</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

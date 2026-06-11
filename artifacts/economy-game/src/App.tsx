import { useState } from "react";
import { Switch, Route, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { Layout } from "@/components/layout";

import JoinPage from "@/pages/join";
import GamePage from "@/pages/game";
import MarketPage from "@/pages/market";
import BankPage from "@/pages/bank";
import HackerPage from "@/pages/hacker";
import LeaderboardPage from "@/pages/leaderboard";
import ChatPage from "@/pages/chat";
import ProfilePage from "@/pages/profile";
import AdminPage from "@/pages/admin";
import GangsPage from "@/pages/gangs";
import MissionsPage from "@/pages/missions";
import RacePage from "@/pages/race";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { playerId } = useAuth();
  if (!playerId) return <Redirect to="/" />;
  return (
    <Layout>
      <Component />
    </Layout>
  );
}

function Router() {
  const { playerId } = useAuth();
  const [adminCode, setAdminCode] = useState<string | null>(() =>
    sessionStorage.getItem("economyAdminCode")
  );

  const handleAdminLogin = (code: string) => {
    sessionStorage.setItem("economyAdminCode", code);
    setAdminCode(code);
  };

  const handleAdminLogout = () => {
    sessionStorage.removeItem("economyAdminCode");
    setAdminCode(null);
  };

  if (adminCode) {
    return <AdminPage adminCode={adminCode} onLogout={handleAdminLogout} />;
  }

  return (
    <Switch>
      <Route path="/">
        {playerId ? <Redirect to="/game" /> : <JoinPage onAdminLogin={handleAdminLogin} />}
      </Route>

      <Route path="/game"><ProtectedRoute component={GamePage} /></Route>
      <Route path="/market"><ProtectedRoute component={MarketPage} /></Route>
      <Route path="/bank"><ProtectedRoute component={BankPage} /></Route>
      <Route path="/hacker"><ProtectedRoute component={HackerPage} /></Route>
      <Route path="/leaderboard"><ProtectedRoute component={LeaderboardPage} /></Route>
      <Route path="/chat"><ProtectedRoute component={ChatPage} /></Route>
      <Route path="/profile"><ProtectedRoute component={ProfilePage} /></Route>
      <Route path="/gangs"><ProtectedRoute component={GangsPage} /></Route>
      <Route path="/missions"><ProtectedRoute component={MissionsPage} /></Route>
      <Route path="/race"><ProtectedRoute component={RacePage} /></Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Router />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;

import { useState, useEffect } from "react";

export function useAuth() {
  const [playerId, setPlayerId] = useState<number | null>(() => {
    const saved = localStorage.getItem("economyGamePlayerId");
    return saved ? parseInt(saved, 10) : null;
  });

  const login = (id: number) => {
    localStorage.setItem("economyGamePlayerId", id.toString());
    setPlayerId(id);
  };

  const logout = () => {
    localStorage.removeItem("economyGamePlayerId");
    setPlayerId(null);
  };

  return { playerId, login, logout };
}
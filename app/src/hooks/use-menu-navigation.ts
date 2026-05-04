import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

export function useMenuNavigation() {
  const navigate = useNavigate();

  useEffect(() => {
    return window.electronAPI.menu.onNavigate((path) => {
      navigate({ to: path as any });
    });
  }, [navigate]);
}

import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useSettingsStore } from "@/providers/store-provider";
import type { Settings } from "@/types/TSettings";

type Theme = Settings["appearance"];

interface ThemeProviderState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeProviderState | undefined>(undefined);

export function ThemeProvider({ children }: PropsWithChildren) {
  const { settings, loadSettings, updateSettings } = useSettingsStore((state) => state);

  const [theme, setThemeState] = useState<Theme>("system");
  const [isInitialized, setIsInitialized] = useState(false);

  // Load settings on mount
  useEffect(() => {
    if (!settings) {
      loadSettings();
    }
  }, [settings, loadSettings]);

  useEffect(() => {
    let removeSystemThemeListener: (() => void) | undefined;

    const initializeTheme = async () => {
      if (!settings) return;

      const savedTheme = settings.appearance;
      setThemeState(savedTheme);

      const isSystemDark = await window.electronAPI.system.getInitialSystemTheme();
      applyTheme(savedTheme, isSystemDark);

      removeSystemThemeListener = window.electronAPI.system.onSystemThemeChange((isDarkMode) => {
        if (document.documentElement.getAttribute("data-theme") === "system") {
          document.documentElement.classList.toggle("dark", isDarkMode);
        }
      });

      setIsInitialized(true);
    };

    initializeTheme();

    return () => {
      if (removeSystemThemeListener) {
        removeSystemThemeListener();
      }
    };
  }, [settings]);

  const applyTheme = (themeToApply: Theme, isSystemDark: boolean) => {
    const root = document.documentElement;
    root.setAttribute("data-theme", themeToApply);

    if (themeToApply === "system") {
      root.classList.toggle("dark", isSystemDark);
    } else {
      root.classList.toggle("dark", themeToApply === "dark");
    }
  };

  const setTheme = useCallback(
    async (newTheme: Theme) => {
      setThemeState(newTheme);
      const isSystemDark = await window.electronAPI.system.getInitialSystemTheme();
      applyTheme(newTheme, isSystemDark);

      // Update store
      await updateSettings({ appearance: newTheme });
    },
    [updateSettings],
  );

  // Render nothing until we have settings to avoid flash of wrong theme
  if (!isInitialized && !settings) {
    return null;
  }

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): ThemeProviderState => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};

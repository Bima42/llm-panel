import { createContext, useContext, useState, useEffect, useCallback, PropsWithChildren } from 'react';
import { useDatabase } from '@/hooks/use-database';
import { Settings } from '@/types/TSettings';

type Theme = Settings['appearance'];

interface ThemeProviderState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeProviderState | undefined>(undefined);

export function ThemeProvider({ children }: PropsWithChildren) {
  const { getSettings, updateSettings } = useDatabase();
  const [theme, setThemeState] = useState<Theme>('system');
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let removeSystemThemeListener: (() => void) | undefined;

    const initializeTheme = async () => {
      try {
        const settings = await getSettings();
        if (!isMounted) return;

        const savedTheme = settings.appearance;
        setThemeState(savedTheme);

        applyTheme(savedTheme, await window.electronAPI.getInitialSystemTheme());

        removeSystemThemeListener = window.electronAPI.onSystemThemeChange((isDarkMode) => {
          if (document.documentElement.getAttribute('data-theme') === 'system') {
            document.documentElement.classList.toggle('dark', isDarkMode);
          }
        });
        
        setIsInitialized(true);
      } catch (error) {
        console.error("Failed to initialize theme:", error);
      }
    };

    initializeTheme();

    return () => {
      isMounted = false;
      if (removeSystemThemeListener) {
        removeSystemThemeListener();
      }
    };
  }, [getSettings]);

  const applyTheme = (themeToApply: Theme, isSystemDark: boolean) => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeToApply);
    
    if (themeToApply === 'system') {
      root.classList.toggle('dark', isSystemDark);
    } else {
      root.classList.toggle('dark', themeToApply === 'dark');
    }
  };
  
  const setTheme = useCallback(async (newTheme: Theme) => {
    setThemeState(newTheme);
    applyTheme(newTheme, await window.electronAPI.getInitialSystemTheme());
    
    try {
      const currentSettings = await getSettings();
      await updateSettings({ ...currentSettings, appearance: newTheme });
    } catch (error) {
      console.error("Failed to update theme settings:", error);
    }
  }, [getSettings, updateSettings]);

  if (!isInitialized) {
    return null;
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = (): ThemeProviderState => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
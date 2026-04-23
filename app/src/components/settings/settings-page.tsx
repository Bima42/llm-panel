import { Link } from '@tanstack/react-router';
import { Home } from 'lucide-react';
import { useTheme } from '@/providers/theme-provider';
import { SimpleButton } from '@/components/ui/simple-button';
import { AppearanceSwitcher } from './appearance-switcher';
import { OpenRouterApiKeyManager } from './api-key';
import { FileExclusionsSet } from './file-ignore';
import { SkillsPathPicker } from './skills-path-picker';

export function SettingsPage() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="h-full flex flex-col bg-background text-foreground">
      <header className="flex-shrink-0 p-3 flex items-center gap-4 border-b border-border bg-background">
        <Link to="/">
          <SimpleButton
            icon={Home}
            label="Back to chat"
            size="md"
          />
        </Link>
        <h1 className="text-lg font-semibold text-foreground">
          Settings
        </h1>
      </header>

      <main className="flex-1 overflow-y-auto p-6 space-y-8 max-w-4xl mx-auto w-full">
        <AppearanceSwitcher
          theme={theme}
          onAppearanceChange={setTheme}
        />
        
        <OpenRouterApiKeyManager />
        
        <SkillsPathPicker />
        
        <FileExclusionsSet />
      </main>
    </div>
  );
}
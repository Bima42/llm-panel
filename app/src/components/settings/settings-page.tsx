import { useState, useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { Home, Monitor, Sun, Moon } from 'lucide-react';
import { useDatabase } from '@/hooks/use-database';
import { Settings } from '@/types/TSettings';
import { useTheme } from '@/providers/theme-provider';
import { SimpleButton } from '@/components/ui/simple-button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

type AppearanceSwitcherProps = {
  theme: Settings['appearance'];
  onAppearanceChange: (value: Settings['appearance']) => void;
};

function AppearanceSwitcher({ theme, onAppearanceChange }: AppearanceSwitcherProps) {
  return (
    <section>
      <h2 className="text-base font-semibold text-neutral-700 mb-1">Appearance</h2>
      <p className="text-sm text-neutral-500 mb-3">Choose how the application looks.</p>
      <Tabs 
        value={theme} 
        onValueChange={(value) => onAppearanceChange(value as Settings['appearance'])} 
        className="w-fit"
      >
        <TabsList className="bg-neutral-200 p-1 rounded-lg">
          <TabsTrigger value="system" className="data-[state=active]:bg-neutral-0 data-[state=active]:shadow-md rounded-md">
            <Monitor className="mr-2 h-4 w-4" />
            System
          </TabsTrigger>
          <TabsTrigger value="light" className="data-[state=active]:bg-neutral-0 data-[state=active]:shadow-md rounded-md">
            <Sun className="mr-2 h-4 w-4" />
            Light
          </TabsTrigger>
          <TabsTrigger value="dark" className="data-[state=active]:bg-neutral-0 data-[state=active]:shadow-md rounded-md">
            <Moon className="mr-2 h-4 w-4" />
            Dark
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </section>
  );
}

function FileExclusionsSet() {
  const { getSettings, updateSettings } = useDatabase();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [exclusionsText, setExclusionsText] = useState('');

  useEffect(() => {
    const fetchSettings = async () => {
      const currentSettings = await getSettings();
      setSettings(currentSettings);
      setExclusionsText(currentSettings.globalFileExclusions.join(', '));
    };
    fetchSettings();
  }, [getSettings]);
  
  useEffect(() => {
    if (!settings || exclusionsText === settings.globalFileExclusions.join(', ')) {
      return;
    }

    const handler = setTimeout(() => {
      const updatedExclusions = exclusionsText
        .split(',')
        .map(item => item.trim())
        .filter(Boolean);
      
      const newSettings = { ...settings, globalFileExclusions: updatedExclusions };
      setSettings(newSettings);
      updateSettings(newSettings);
    }, 500);

    return () => {
      clearTimeout(handler);
    };
  }, [exclusionsText, settings, updateSettings]);

  if (!settings) {
    return <div className="text-neutral-500">Loading file exclusions...</div>;
  }

  return (
    <section>
      <h2 className="text-base font-semibold text-neutral-700 mb-1">Global File Exclusions</h2>
      <p className="text-sm text-neutral-500 mb-3">
        Paths to exclude from the context. Separate each entry with a comma.
      </p>
      <Textarea
        value={exclusionsText}
        onChange={(e) => setExclusionsText(e.target.value)}
        placeholder="e.g., node_modules/, .git/, dist/, *.log"
        className="min-h-[120px] text-sm font-mono"
        rows={5}
      />
    </section>
  );
}


export function SettingsPage() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="h-screen flex flex-col bg-neutral-50 text-neutral-800">
      <header className="flex-shrink-0 p-3 flex items-center gap-4 border-b border-neutral-200 bg-neutral-0">
        <Link to="/">
          <SimpleButton 
            icon={Home} 
            label="Back to chat" 
            size="md" 
          />
        </Link>
        <h1 className="text-lg font-semibold text-neutral-700">
          Settings
        </h1>
      </header>

      <main className="flex-1 overflow-y-auto p-6 space-y-8 max-w-4xl mx-auto w-full">
        <AppearanceSwitcher
          theme={theme}
          onAppearanceChange={setTheme}
        />

        <FileExclusionsSet />
      </main>
    </div>
  );
}
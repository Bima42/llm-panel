import { useState, useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { Home, Monitor, Sun, Moon } from 'lucide-react';
import { useDatabase } from '@/hooks/use-database';
import { Settings } from '@/types/TSettings';
import { SimpleButton } from '@/components/ui/simple-button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

type AppearanceSwitcherProps = {
  settings: Settings;
  onAppearanceChange: (value: string) => void;
};

function AppearanceSwitcher({ settings, onAppearanceChange }: AppearanceSwitcherProps) {
  return (
    <section>
      <h2 className="text-base font-semibold text-neutral-600 mb-1">Appearance</h2>
      <p className="text-sm text-neutral-500 mb-3">Choose how the application looks.</p>
      <Tabs value={settings.appearance} onValueChange={onAppearanceChange} className="w-fit">
        <TabsList className="bg-neutral-200 p-1 rounded-lg">
          <TabsTrigger value="system" className="data-[state=active]:bg-white data-[state=active]:shadow-md rounded-md">
            <Monitor className="mr-2 h-4 w-4" />
            System
          </TabsTrigger>
          <TabsTrigger value="light" className="data-[state=active]:bg-white data-[state=active]:shadow-md rounded-md">
            <Sun className="mr-2 h-4 w-4" />
            Light
          </TabsTrigger>
          <TabsTrigger value="dark" className="data-[state=active]:bg-white data-[state=active]:shadow-md rounded-md">
            <Moon className="mr-2 h-4 w-4" />
            Dark
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </section>
  );
}

type FileExclusionsSetProps = {
  settings: Settings;
  setSettings: React.Dispatch<React.SetStateAction<Settings | null>>;
  updateSettings: (newSettings: Settings) => Promise<void>;
};

function FileExclusionsSet({ settings, setSettings, updateSettings }: FileExclusionsSetProps) {
  const [exclusionsText, setExclusionsText] = useState('');

  useEffect(() => {
    setExclusionsText(settings.globalFileExclusions.join(', '));
  }, [settings.globalFileExclusions]);

  useEffect(() => {
    if (exclusionsText === settings.globalFileExclusions.join(', ')) {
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
  }, [exclusionsText, settings, setSettings, updateSettings]);

  return (
    <section>
      <h2 className="text-base font-semibold text-neutral-600 mb-1">Global File Exclusions</h2>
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
  const [settings, setSettings] = useState<Settings | null>(null);
  const { getSettings, updateSettings } = useDatabase();

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const currentSettings = await getSettings();
        setSettings(currentSettings);
      } catch (error) {
        console.error("❌ Error fetching settings:", error);
      }
    };
    fetchSettings();
  }, [getSettings]);


  const handleAppearanceChange = (value: string) => {
    if (settings && (value === 'system' || value === 'light' || value === 'dark')) {
      const newSettings = { ...settings, appearance: value as Settings['appearance'] };
      setSettings(newSettings);
      updateSettings(newSettings);
    }
  };

  if (!settings) {
    return (
        <div className="h-screen flex items-center justify-center">
            <p>Loading settings...</p>
        </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-neutral-50/50 text-neutral-800">
      <header className="flex-shrink-0 p-3 flex items-center gap-4 border-b border-neutral-200 bg-white">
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
          settings={settings}
          onAppearanceChange={handleAppearanceChange}
        />

        <FileExclusionsSet 
          settings={settings}
          setSettings={setSettings}
          updateSettings={updateSettings}
        />
      </main>
    </div>
  );
}
import { useState, useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { Home, Monitor, Sun, Moon } from 'lucide-react';
import { useDatabase } from '@/hooks/use-database';
import { Settings } from '@/types/TSettings';
import { SimpleButton } from '@/components/ui/simple-button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

export function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [exclusionsText, setExclusionsText] = useState('');
  const { getSettings, updateSettings } = useDatabase();

  // Fetch initial settings
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const currentSettings = await getSettings();
        setSettings(currentSettings);
        // Initialize textarea content from settings
        setExclusionsText(currentSettings.globalFileExclusions.join(', '));
      } catch (error) {
        console.error("❌ Error fetching settings:", error);
      }
    };
    fetchSettings();
  }, [getSettings]);

  // Debounced update for file exclusions
  useEffect(() => {
    if (!settings || exclusionsText === settings.globalFileExclusions.join(', ')) {
      return;
    }
    const handler = setTimeout(() => {
      const updatedExclusions = exclusionsText
        .split(',')
        .map(item => item.trim())
        .filter(Boolean); // Remove empty strings
      
      const newSettings = { ...settings, globalFileExclusions: updatedExclusions };
      setSettings(newSettings); // Optimistic update
      updateSettings(newSettings);
    }, 500);

    return () => {
      clearTimeout(handler);
    };
  }, [exclusionsText, settings, updateSettings]);


  const handleAppearanceChange = (value: string) => {
    if (settings && (value === 'system' || value === 'light' || value === 'dark')) {
      // Here is the fix: we use a type assertion
      const newSettings = { ...settings, appearance: value as Settings['appearance'] };
      setSettings(newSettings); // Optimistic update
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
      {/* Header */}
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

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6 space-y-8 max-w-4xl mx-auto w-full">
        {/* -- Appearance Section -- */}
        <section>
          <h2 className="text-base font-semibold text-neutral-600 mb-1">Appearance</h2>
          <p className="text-sm text-neutral-500 mb-3">Choose how the application looks.</p>
          <Tabs value={settings.appearance} onValueChange={handleAppearanceChange} className="w-fit">
            <TabsList>
              <TabsTrigger value="system">
                <Monitor className="mr-2 h-4 w-4" />
                System
              </TabsTrigger>
              <TabsTrigger value="light">
                <Sun className="mr-2 h-4 w-4" />
                Light
              </TabsTrigger>
              <TabsTrigger value="dark">
                <Moon className="mr-2 h-4 w-4" />
                Dark
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </section>

        {/* -- Global File Exclusions Section -- */}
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
      </main>
    </div>
  );
}
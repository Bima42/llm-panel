import { useState, useEffect } from 'react';
import { useDatabase } from '@/hooks/use-database';
import { Settings } from '@/types/TSettings';
import { Textarea } from '@/components/ui/textarea';

export function FileExclusionsSet() {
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
    return <div className="text-muted-foreground">Loading file exclusions...</div>;
  }

  return (
    <section>
      <h2 className="text-base font-semibold text-foreground mb-1">Global File Exclusions</h2>
      <p className="text-sm text-muted-foreground mb-3">
        Paths to exclude from the context. Separate each entry with a comma.
      </p>
      <Textarea
        value={exclusionsText}
        onChange={(e) => setExclusionsText(e.target.value)}
        placeholder="e.g., node_modules/, .git/, dist/, *.log"
        className="min-h-[120px] text-sm"
        rows={5}
      />
    </section>
  );
}
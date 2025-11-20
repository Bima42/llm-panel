import { useState, useEffect } from 'react';
import { useSettingsStore } from '@/providers/store-provider';
import { Textarea } from '@/components/ui/textarea';

export function FileExclusionsSet() {
  const { settings, updateSettings, loadSettings } = useSettingsStore((state) => state);
  
  const [exclusionsText, setExclusionsText] = useState('');
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    if (!settings) {
      loadSettings();
    }
  }, [settings, loadSettings]);

  useEffect(() => {
    if (settings && !isInitialized) {
      setExclusionsText(settings.globalFileExclusions.join(', '));
      setIsInitialized(true);
    }
  }, [settings, isInitialized]);

  useEffect(() => {
    if (!settings || !isInitialized) return;
    
    if (exclusionsText === settings.globalFileExclusions.join(', ')) return;

    const handler = setTimeout(() => {
      const updatedExclusions = exclusionsText
        .split(',')
        .map(item => item.trim())
        .filter(Boolean);

      updateSettings({ globalFileExclusions: updatedExclusions });
    }, 500);

    return () => clearTimeout(handler);
  }, [exclusionsText, settings, updateSettings, isInitialized]);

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
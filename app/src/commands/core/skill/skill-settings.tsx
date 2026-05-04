import { useEffect } from 'react';
import { useSettingsStore } from '@/providers/store-provider';
import { PathPicker } from '@/components/ui/path-picker';

export function SkillSettings() {
    const { settings, updateSettings, loadSettings } = useSettingsStore((state) => state);

    useEffect(() => {
        if (!settings) {
            loadSettings();
        }
    }, [settings, loadSettings]);

    if (!settings) {
        return <div className="h-10 w-full animate-pulse bg-muted rounded" />;
    }

    return (
        <section>
            <h2 className="text-base font-semibold text-foreground mb-1">Skills Path</h2>
            <p className="text-sm text-muted-foreground mb-3">
                Directory containing your skill folders. Used by the /skill command.
            </p>
            <PathPicker
                value={settings.skillsPath}
                onChange={(path) => updateSettings({ skillsPath: path })}
            />
        </section>
    );
}
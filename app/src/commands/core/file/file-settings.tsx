import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useSettingsStore } from '@/providers/store-provider';
import { Input } from '@/components/ui/input';

export function FileSettings() {
    const { settings, updateSettings, loadSettings } = useSettingsStore((state) => state);
    const [inputValue, setInputValue] = useState('');

    useEffect(() => {
        if (!settings) loadSettings();
    }, [settings, loadSettings]);

    if (!settings) {
        return <div className="h-10 w-full animate-pulse bg-muted rounded" />;
    }

    const extensions = settings.fileCommandIgnoredExtensions;

    const handleAdd = () => {
        const normalized = inputValue.trim().replace(/^\./, '').toLowerCase();
        if (!normalized || extensions.includes(normalized)) {
            setInputValue('');
            return;
        }
        updateSettings({ fileCommandIgnoredExtensions: [...extensions, normalized] });
        setInputValue('');
    };

    const handleRemove = (ext: string) => {
        updateSettings({ fileCommandIgnoredExtensions: extensions.filter((e) => e !== ext) });
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAdd();
        }
    };

    return (
        <section>
            <h2 className="text-base font-semibold text-foreground mb-1">Ignored Extensions</h2>
            <p className="text-sm text-muted-foreground mb-3">
                File extensions excluded from the /file command dropdown and folder insertion.
            </p>
            <div className="space-y-3">
                <Input
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder=".pdf or pdf"
                    className="h-8 text-xs"
                />
                <div className="flex flex-wrap gap-1.5 rounded-md border border-border bg-muted/40 p-3 min-h-[80px]">
                    {extensions.length === 0 ? (
                        <span className="text-xs text-muted-foreground italic self-center">
                            No extensions blocked.
                        </span>
                    ) : (
                        extensions.map((ext) => (
                            <span
                                key={ext}
                                className="flex items-center gap-1 bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs border border-transparent hover:border-border transition-colors"
                            >
                                .{ext}
                                <button
                                    onClick={() => handleRemove(ext)}
                                    className="text-muted-foreground hover:text-destructive transition-colors ml-0.5"
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            </span>
                        ))
                    )}
                </div>
            </div>
        </section>
    );
}
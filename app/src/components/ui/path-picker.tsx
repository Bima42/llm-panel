import { cn } from '@/lib/utils';

const btnClass = cn(
    'inline-flex items-center justify-center rounded-md bg-secondary px-3 py-2',
    'text-sm font-medium text-secondary-foreground hover:bg-secondary-hover transition-colors'
);

interface PathPickerProps {
    value: string | null;
    onChange: (path: string | null) => void;
    selectLabel?: string;
}

export function PathPicker({ value, onChange, selectLabel = 'Select folder' }: PathPickerProps) {
    const handleSelect = async () => {
        const result = await window.electronAPI.system.openDirectory();
        if (result.path) {
            onChange(result.path);
        }
    };

    if (!value) {
        return (
            <button onClick={handleSelect} className={btnClass}>
                {selectLabel}
            </button>
        );
    }

    return (
        <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-foreground truncate">
                {value}
            </div>
            <button onClick={handleSelect} className={btnClass}>
                Change
            </button>
            <button onClick={() => onChange(null)} className={btnClass}>
                Clear
            </button>
        </div>
    );
}
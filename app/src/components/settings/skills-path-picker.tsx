import { useEffect } from "react";
import { useSettingsStore } from "@/providers/store-provider";

export function SkillsPathPicker() {
  const { settings, updateSettings, loadSettings } = useSettingsStore((state) => state);

  useEffect(() => {
    if (!settings) {
      loadSettings();
    }
  }, [settings, loadSettings]);

  const handleSelect = async () => {
    const result = await window.electronAPI.system.openDirectory();
    if (result.path) {
      await updateSettings({ skillsPath: result.path });
    }
  };

  const handleClear = () => {
    updateSettings({ skillsPath: null });
  };

  if (!settings) {
    return <div className="h-10 w-full animate-pulse bg-muted rounded" />;
  }

  return (
    <section>
      <h2 className="text-base font-semibold text-foreground mb-1">Skills Path</h2>
      <p className="text-sm text-muted-foreground mb-3">
        Directory containing your skill folders. Used by the /skill command.
      </p>
      <div className="flex items-center gap-2">
        {settings.skillsPath ? (
          <>
            <div className="flex-1 min-w-0 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-foreground truncate">
              {settings.skillsPath}
            </div>
            <button
              onClick={handleSelect}
              className="inline-flex items-center justify-center rounded-md bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground hover:bg-secondary-hover transition-colors"
            >
              Change
            </button>
            <button
              onClick={handleClear}
              className="inline-flex items-center justify-center rounded-md bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground hover:bg-secondary-hover transition-colors"
            >
              Clear
            </button>
          </>
        ) : (
          <button
            onClick={handleSelect}
            className="inline-flex items-center justify-center rounded-md bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground hover:bg-secondary-hover transition-colors"
          >
            Select folder
          </button>
        )}
      </div>
    </section>
  );
}

import { useState, useEffect } from "react";
import { useSettingsStore } from "@/providers/store-provider";
import { FileIgnoreDialog } from "@/components/dialog/dialog-file-ignore";
import { TooltipWrapper } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function FileExclusionsSet() {
  const { settings, updateSettings, loadSettings } = useSettingsStore((state) => state);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  useEffect(() => {
    if (!settings) {
      loadSettings();
    }
  }, [settings, loadSettings]);

  const handleUpdate = async (newPatterns: string[]) => {
    await updateSettings({ globalFileExclusions: newPatterns });
  };

  if (!settings) {
    return <div className="h-10 w-full animate-pulse bg-muted rounded" />;
  }

  const patterns = settings.globalFileExclusions;

  return (
    <section>
      <h2 className="text-base font-semibold text-foreground mb-1">Default File Exclusions</h2>
      <p className="text-sm text-muted-foreground mb-3">
        Path patterns excluded by default. New chats inherit these and can override them
        individually.
      </p>

      <TooltipWrapper text="Click to manage default exclusions">
        <div
          onClick={() => setIsDialogOpen(true)}
          className={cn(
            "flex items-center w-full rounded-md border border-border bg-muted/40 px-3 py-2 text-sm",
            "hover:bg-muted/60 cursor-pointer transition-colors min-h-[40px]",
          )}
        >
          {patterns.length === 0 ? (
            <span className="text-muted-foreground italic">No default exclusions set</span>
          ) : (
            <div className="flex flex-wrap gap-1.5 overflow-hidden h-6">
              {patterns.slice(0, 5).map((pattern, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center px-1.5 rounded text-xs bg-background border border-border text-foreground whitespace-nowrap"
                >
                  {pattern}
                </span>
              ))}
              {patterns.length > 5 && (
                <span className="text-xs text-muted-foreground self-center pl-1">
                  +{patterns.length - 5} more
                </span>
              )}
            </div>
          )}
        </div>
      </TooltipWrapper>

      <FileIgnoreDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        patterns={settings.globalFileExclusions}
        onUpdate={handleUpdate}
      />
    </section>
  );
}

import { useState } from "react";
import { X, Info } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface FileIgnoreDialogProps {
  isOpen: boolean;
  onClose: () => void;
  patterns: string[];
  onUpdate: (patterns: string[]) => Promise<void>;
}

export function FileIgnoreDialog({ isOpen, onClose, patterns, onUpdate }: FileIgnoreDialogProps) {
  const [inputValue, setInputValue] = useState("");

  const handleAddPattern = async () => {
    const trimmed = inputValue.trim();
    if (trimmed && !patterns.includes(trimmed)) {
      const newPatterns = [...patterns, trimmed];
      await onUpdate(newPatterns);
      setInputValue("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddPattern();
    }
  };

  const handleRemovePattern = async (patternToRemove: string) => {
    const newPatterns = patterns.filter((p) => p !== patternToRemove);
    await onUpdate(newPatterns);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[800px] border-border bg-background text-foreground">
        <DialogHeader>
          <DialogTitle>File Ignore</DialogTitle>
          <DialogDescription>Manage the list of files and directories ignored.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <Input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="e.g., node_modules/ or *.log"
            className="flex-1 h-8 text-xs md:text-xs placeholder:text-muted-foreground/50"
          />
          {/* Patterns List */}
          <div className="border border-border rounded-md bg-card p-4 min-h-[300px] max-h-[500px] overflow-y-auto">
            {patterns.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground italic">
                No ignore patterns set.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {patterns.map((pattern) => (
                  <div
                    key={pattern}
                    className="flex items-center gap-1 bg-secondary text-secondary-foreground px-2 py-1 rounded-md text-xs group border border-transparent hover:border-border transition-colors"
                  >
                    <span>{pattern}</span>
                    <button
                      onClick={() => handleRemovePattern(pattern)}
                      className="text-muted-foreground hover:text-destructive transition-colors ml-1"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Syntax Guide */}
          <div className="bg-muted/50 rounded-md p-3 text-xs text-muted-foreground flex gap-3 items-start">
            <Info className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">Pattern Guide:</p>
              <ul className="list-disc list-inside space-y-0.5 ml-1">
                <li>
                  <code>folder/</code> : Exclude directory
                </li>
                <li>
                  <code>*.log</code> : Exclude by extension
                </li>
                <li>
                  <code>file.txt</code> : Exclude specific file
                </li>
                <li>
                  <code>src/**/test</code> : Nested patterns
                </li>
              </ul>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

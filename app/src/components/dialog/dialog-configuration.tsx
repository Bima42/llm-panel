import { ChevronsUpDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getTopLevelFolders } from "@/commands/lib/file-search";
import { useFileTree } from "@/commands/lib/use-file-tree";
import { ModelSelectorDropdown } from "@/components/chat/model-selector-dropdown";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useChatStore, useSettingsStore } from "@/providers/store-provider";
import type { ConversationConfig } from "@/types/TSettings";

// Stable reference — prevents useFileTree from re-fetching on every render
const EMPTY_EXCLUSIONS: string[] = [];

interface ConfigurationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (config: Omit<ConversationConfig, "id">) => void;
  initialConfig?: ConversationConfig;
}

export function ConfigurationDialog({
  isOpen,
  onClose,
  onSave,
  initialConfig,
}: ConfigurationDialogProps) {
  const fetchModels = useChatStore((state) => state.fetchModels);
  const openRouterModels = useChatStore((state) => state.models);
  const customModels = useSettingsStore(
    (state) => state.settings?.customModels ?? [],
  );
  const skillsPath = useSettingsStore((state) => state.settings?.skillsPath);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [modelId, setModelId] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);

  const { tree, isLoading: isLoadingTree } = useFileTree(
    skillsPath,
    EMPTY_EXCLUSIONS,
  );
  const skillFolders = useMemo(() => getTopLevelFolders(tree), [tree]);

  const selectedModelName = useMemo(() => {
    const allModels = [...customModels, ...openRouterModels];
    return allModels.find((m) => m.id === modelId)?.name ?? null;
  }, [customModels, openRouterModels, modelId]);

  // Reset form state whenever the dialog opens
  useEffect(() => {
    if (!isOpen) return;
    fetchModels();
    setName(initialConfig?.name ?? "");
    setDescription(initialConfig?.description ?? "");
    setModelId(initialConfig?.modelId ?? "");
    setSelectedSkills(initialConfig?.skills ?? []);
  }, [isOpen, initialConfig, fetchModels]);

  const toggleSkill = (skillName: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skillName)
        ? prev.filter((s) => s !== skillName)
        : [...prev, skillName],
    );
  };

  const canSave = name.trim().length > 0 && modelId.length > 0;

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      name: name.trim(),
      description: description.trim() || undefined,
      modelId,
      skills: selectedSkills,
    });
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[480px] border-border bg-background text-foreground">
        <DialogHeader>
          <DialogTitle>
            {initialConfig ? "Edit Configuration" : "New Configuration"}
          </DialogTitle>
          <DialogDescription>
            Configure a reusable model + skills bundle.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">Name</p>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Configuration"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">
              Description{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </p>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this configuration do?"
              rows={2}
              className="w-full resize-none rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/50 transition-[border,box-shadow]"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">Model</p>
            <ModelSelectorDropdown
              selectedModelId={modelId}
              onModelSelect={setModelId}
            >
              <Button
                variant="outline"
                role="combobox"
                className="w-full justify-between font-normal bg-muted/40"
              >
                <span
                  className={cn(
                    "truncate",
                    !selectedModelName && "text-muted-foreground",
                  )}
                >
                  {selectedModelName ?? "Select a model…"}
                </span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </ModelSelectorDropdown>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">Skills</p>
            {!skillsPath ? (
              <p className="text-sm text-muted-foreground italic">
                No skills path configured. Set it in the Commands section first.
              </p>
            ) : isLoadingTree ? (
              <div className="h-8 w-full animate-pulse rounded bg-muted" />
            ) : skillFolders.length === 0 ? (
              <p className="text-sm text-muted-foreground italic">
                No skill folders found at the configured path.
              </p>
            ) : (
              <ScrollArea className="h-40 rounded-md border border-border bg-muted/40">
                <div className="divide-y divide-border">
                  {skillFolders.map((folder) => (
                    <label
                      key={folder.name}
                      className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-muted/50 transition-colors"
                    >
                      <Checkbox
                        checked={selectedSkills.includes(folder.name)}
                        onCheckedChange={() => toggleSkill(folder.name)}
                      />
                      <span className="text-sm font-mono text-foreground">
                        {folder.name}
                      </span>
                    </label>
                  ))}
                </div>
              </ScrollArea>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!canSave}>
            {initialConfig ? "Save changes" : "Create configuration"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

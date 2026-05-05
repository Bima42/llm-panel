import { Folder } from "lucide-react";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { CommandItem } from "@/commands/components/command-item";
import { CommandList } from "@/commands/components/command-list";
import { highlightPositions } from "@/commands/components/highlight-match";
import {
  type FzfResult,
  flattenFileTree,
  getTopLevelFolders,
  namePositions,
} from "@/commands/lib/file-search";
import { insertFolderNode } from "@/commands/lib/insert-nodes";
import { useDropdownNav } from "@/commands/lib/use-dropdown-nav";
import { useFileTree } from "@/commands/lib/use-file-tree";
import { useFzfSearch } from "@/commands/lib/use-fzf-search";
import type { CommandDropdownProps } from "@/commands/types";
import { useSettingsStore } from "@/providers/store-provider";

const EMPTY_EXCLUSIONS: string[] = [];

export function SkillDropdown({ query, editor, onSubmit }: CommandDropdownProps) {
  const skillsPath = useSettingsStore((state) => state.settings?.skillsPath);

  const { tree: rawTree, isLoading } = useFileTree(skillsPath, EMPTY_EXCLUSIONS);

  const allFolders = useMemo(
    () => flattenFileTree(rawTree).filter((item) => item.type === "folder"),
    [rawTree],
  );

  const fzfResults = useFzfSearch(allFolders, query);

  const results = useMemo(() => {
    if (!query.trim()) {
      return getTopLevelFolders(rawTree).map((item) => ({
        item,
        positions: new Set<number>(),
      }));
    }
    return fzfResults;
  }, [rawTree, query, fzfResults]);

  const handleSelect = useCallback(
    async (result: FzfResult) => {
      if (!skillsPath) return;
      try {
        await insertFolderNode(editor, onSubmit, result.item, skillsPath, {
          icon: "Library",
          label: "skill",
        });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to insert skill");
      }
    },
    [editor, skillsPath, onSubmit],
  );

  const { selectedIndex, setSelectedIndex, selectedItemRef } = useDropdownNav(
    editor,
    results,
    handleSelect,
    query,
  );

  if (!skillsPath) {
    return (
      <div className="px-2 py-3 text-xs text-muted-foreground">
        No skills path configured. Set it in Settings.
      </div>
    );
  }

  return (
    <CommandList
      isLoading={isLoading}
      loadingMessage="Loading skills…"
      isEmpty={results.length === 0}
      emptyMessage="No skills found"
      maxHeight={280}
    >
      {results.map((result, i) => (
        <CommandItem
          key={result.item.path}
          ref={i === selectedIndex ? selectedItemRef : undefined}
          isSelected={i === selectedIndex}
          icon={<Folder size={12} />}
          label={highlightPositions(result.item.name, namePositions(result))}
          description={
            result.item.displayPath && result.item.displayPath !== result.item.name
              ? highlightPositions(result.item.displayPath, result.positions)
              : undefined
          }
          onClick={() => handleSelect(result)}
          onMouseEnter={() => setSelectedIndex(i)}
        />
      ))}
    </CommandList>
  );
}
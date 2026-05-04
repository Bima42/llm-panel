import { useCallback, useMemo } from "react";
import { File, Folder } from "lucide-react";
import { toast } from "sonner";
import { CommandDropdownProps } from "@/commands/types";
import { FzfResult } from "@/commands/lib/file-search";
import { CommandList } from "@/commands/components/command-list";
import { CommandItem } from "@/commands/components/command-item";
import { highlightPositions } from "@/commands/components/highlight-match";
import { useFileTree } from "@/commands/lib/use-file-tree";
import { useDropdownNav } from "@/commands/lib/use-dropdown-nav";
import { useFzfSearch } from "@/commands/lib/use-fzf-search";
import { insertFileNode, insertFolderNode } from "@/commands/lib/insert-nodes";
import { flattenFileTree, getTopLevelFiles, isExtensionBlocked } from "@/commands/lib/file-search";
import { useSettingsStore } from "@/providers/store-provider";

const EMPTY_EXTENSIONS: string[] = [];

function namePositions(result: FzfResult): Set<number> {
  if (result.positions.size === 0) return result.positions;
  const offset = (result.item.displayPath?.length || 0) - result.item.name.length;
  const filtered = new Set<number>();
  for (const p of result.positions) {
    if (p >= offset) filtered.add(p - offset);
  }
  return filtered;
}

export function FileDropdown({
  query,
  editor,
  worktree,
  fileExclusions,
  onSubmit,
}: CommandDropdownProps) {
  const blockedExtensions = useSettingsStore(
    (state) => state.settings?.fileCommandIgnoredExtensions ?? EMPTY_EXTENSIONS,
  );

  const { tree, isLoading } = useFileTree(worktree, fileExclusions);

  const flatItems = useMemo(() => flattenFileTree(tree), [tree]);

  const filteredItems = useMemo(
    () =>
      flatItems.filter(
        (item) => item.type === "folder" || !isExtensionBlocked(item.name, blockedExtensions),
      ),
    [flatItems, blockedExtensions],
  );

  const fzfResults = useFzfSearch(filteredItems, query);

  const results = useMemo(() => {
    if (!query.trim()) {
      return getTopLevelFiles(tree)
        .filter(
          (item) => item.type === "folder" || !isExtensionBlocked(item.name, blockedExtensions),
        )
        .map((item) => ({ item, positions: new Set<number>() }));
    }
    return fzfResults;
  }, [tree, query, fzfResults, blockedExtensions]);

  const handleSelect = useCallback(
    async (result: FzfResult) => {
      if (!worktree) return;
      const { item } = result;
      try {
        if (item.type === "file") {
          await insertFileNode(editor, onSubmit, item, worktree);
        } else {
          await insertFolderNode(
            editor,
            onSubmit,
            item,
            worktree,
            { icon: "Folder", label: "folder" },
            blockedExtensions,
          );
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to insert");
      }
    },
    [editor, worktree, onSubmit, blockedExtensions],
  );

  const { selectedIndex, setSelectedIndex, selectedItemRef } = useDropdownNav(
    editor,
    results,
    handleSelect,
    query,
  );

  if (!worktree || worktree === "/no/worktree/selected") {
    return (
      <div className="px-2 py-3 text-xs text-muted-foreground">
        No worktree selected. Set a worktree in settings.
      </div>
    );
  }

  if (!worktree || worktree === "/no/worktree/selected") {
    return (
      <CommandList
        isLoading={isLoading}
        loadingMessage="Loading files…"
        isEmpty={results.length === 0}
        emptyMessage="No files found"
        maxHeight={280}
      >
        {results.map((result, i) => (
          <CommandItem
            key={result.item.path}
            ref={i === selectedIndex ? selectedItemRef : undefined}
            isSelected={i === selectedIndex}
            icon={result.item.type === "folder" ? <Folder size={12} /> : <File size={12} />}
            label={highlightPositions(result.item.name, namePositions(result))}
            description={
              result.item.displayPath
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

  return (
    <CommandList
      isLoading={isLoading}
      loadingMessage="Loading files…"
      isEmpty={items.length === 0}
      emptyMessage="No files found"
      maxHeight={280}
    >
      {items.map((item, i) => (
        <CommandItem
          key={item.path}
          ref={i === selectedIndex ? selectedItemRef : undefined}
          isSelected={i === selectedIndex}
          icon={item.type === "folder" ? <Folder size={12} /> : <File size={12} />}
          label={highlightMatch(item.name, query)}
          description={item.displayPath ? highlightMatch(item.displayPath, query) : undefined}
          onClick={() => handleSelect(item)}
          onMouseEnter={() => setSelectedIndex(i)}
        />
      ))}
    </CommandList>
  );
}

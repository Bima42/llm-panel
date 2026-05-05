import {
  $createParagraphNode,
  $getSelection,
  $isRangeSelection,
} from "lexical";
import { Bot } from "lucide-react";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { CommandItem } from "@/commands/components/command-item";
import { CommandList } from "@/commands/components/command-list";
import { highlightMatch } from "@/commands/components/highlight-match";
import { getTopLevelFolders } from "@/commands/lib/file-search";
import { insertFolderNode } from "@/commands/lib/insert-nodes";
import { useDropdownNav } from "@/commands/lib/use-dropdown-nav";
import { useFileTree } from "@/commands/lib/use-file-tree";
import type { CommandDropdownProps } from "@/commands/types";
import { useChatStore, useSettingsStore } from "@/providers/store-provider";
import type { ConversationConfig } from "@/types/TSettings";

const EMPTY_EXCLUSIONS: string[] = [];
const EMPTY_EXTENSIONS: string[] = [];

/**
 * Filters the configurations list against the current typeahead query.
 * Case-insensitive substring match on name and description.
 */
function filterConfigurations(
  configurations: ConversationConfig[],
  query: string,
): ConversationConfig[] {
  const q = query.trim().toLowerCase();
  if (!q) return configurations;
  return configurations.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.description?.toLowerCase().includes(q) ?? false),
  );
}

/**
 * Inserts an empty paragraph at the current Lexical selection.
 * Used as a separator between consecutive CollapsibleNodes.
 */
function insertParagraphSeparator(
  onSubmit: (insertFn: () => void) => void,
): Promise<void> {
  return new Promise<void>((resolve) => {
    onSubmit(() => {
      const sel = $getSelection();
      if ($isRangeSelection(sel)) {
        sel.insertNodes([$createParagraphNode()]);
      }
      resolve();
    });
  });
}

export function ConfigurationDropdown({
  query,
  editor,
  onSubmit,
}: CommandDropdownProps) {
  const configurations = useSettingsStore(
    (state) => state.settings?.configurations ?? [],
  );
  const skillsPath = useSettingsStore((state) => state.settings?.skillsPath);
  const blockedExtensions = useSettingsStore(
    (state) => state.settings?.fileCommandIgnoredExtensions ?? EMPTY_EXTENSIONS,
  );
  const setLLMModel = useChatStore((state) => state.setLLMModel);

  const { tree: skillTree, isLoading } = useFileTree(
    skillsPath,
    EMPTY_EXCLUSIONS,
  );
  const topLevelFolders = useMemo(
    () => getTopLevelFolders(skillTree),
    [skillTree],
  );

  const filteredConfigurations = useMemo(
    () => filterConfigurations(configurations, query),
    [configurations, query],
  );

  const handleSelect = useCallback(
    async (config: ConversationConfig) => {
      setLLMModel(config.modelId);

      if (config.skills.length === 0) {
        onSubmit(() => {});
        return;
      }

      // Resolve skill names to FileTreeItems before starting insertions.
      const skillsToInsert = config.skills
        .map((skillName) => ({
          skillName,
          item: topLevelFolders.find((f) => f.name === skillName),
        }))
        .filter(({ skillName, item }) => {
          if (!item) {
            toast.warning(
              skillsPath
                ? `Skill "${skillName}" not found in skills folder.`
                : `Skill "${skillName}" skipped: no skills path configured.`,
            );
            return false;
          }
          return true;
        }) as {
        skillName: string;
        item: NonNullable<(typeof topLevelFolders)[number]>;
      }[];

      for (let idx = 0; idx < skillsToInsert.length; idx++) {
        const { skillName, item } = skillsToInsert[idx];

        try {
          await insertFolderNode(
            editor,
            onSubmit,
            item,
            skillsPath!,
            { icon: "Library", label: "skill" },
            blockedExtensions,
          );
        } catch (error) {
          toast.error(
            `Failed to insert skill "${skillName}": ${error instanceof Error ? error.message : String(error)}`,
          );
          continue;
        }

        // Insert a blank paragraph between consecutive skill nodes.
        if (idx < skillsToInsert.length - 1) {
          await insertParagraphSeparator(onSubmit);
        }
      }
    },
    [
      editor,
      onSubmit,
      setLLMModel,
      topLevelFolders,
      skillsPath,
      blockedExtensions,
    ],
  );

  const { selectedIndex, setSelectedIndex, selectedItemRef } = useDropdownNav(
    editor,
    filteredConfigurations,
    handleSelect,
    query,
  );

  if (configurations.length === 0) {
    return (
      <div className="px-2 py-3 text-xs text-muted-foreground">
        No configurations saved. Add one via the Commands settings.
      </div>
    );
  }

  return (
    <CommandList
      isLoading={isLoading && !!skillsPath}
      loadingMessage="Loading skills…"
      isEmpty={filteredConfigurations.length === 0}
      emptyMessage="No configurations match your search"
      maxHeight={280}
    >
      {filteredConfigurations.map((config, i) => (
        <CommandItem
          key={config.id}
          ref={i === selectedIndex ? selectedItemRef : undefined}
          isSelected={i === selectedIndex}
          icon={<Bot size={12} />}
          label={highlightMatch(config.name, query)}
          description={
            config.description
              ? `${config.description} · ${config.skills.length} skill${config.skills.length !== 1 ? "s" : ""}`
              : `${config.skills.length} skill${config.skills.length !== 1 ? "s" : ""}`
          }
          onClick={() => handleSelect(config)}
          onMouseEnter={() => setSelectedIndex(i)}
        />
      ))}
    </CommandList>
  );
}

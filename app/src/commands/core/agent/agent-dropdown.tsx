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
import type { AgentConfig } from "@/types/TSettings";

const EMPTY_EXCLUSIONS: string[] = [];
const EMPTY_EXTENSIONS: string[] = [];

/**
 * Filters the agents list against the current typeahead query.
 * Case-insensitive substring match on name and description.
 */
function filterAgents(agents: AgentConfig[], query: string): AgentConfig[] {
  const q = query.trim().toLowerCase();
  if (!q) return agents;
  return agents.filter(
    (a) =>
      a.name.toLowerCase().includes(q) ||
      (a.description?.toLowerCase().includes(q) ?? false),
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

export function AgentDropdown({
  query,
  editor,
  onSubmit,
}: CommandDropdownProps) {
  const agents = useSettingsStore((state) => state.settings?.agents ?? []);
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

  const filteredAgents = useMemo(
    () => filterAgents(agents, query),
    [agents, query],
  );

  const handleSelect = useCallback(
    async (agent: AgentConfig) => {
      setLLMModel(agent.modelId);

      if (agent.skills.length === 0) {
        onSubmit(() => {});
        return;
      }

      // Resolve skill names to FileTreeItems before starting insertions.
      const skillsToInsert = agent.skills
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
    filteredAgents,
    handleSelect,
    query,
  );

  if (agents.length === 0) {
    return (
      <div className="px-2 py-3 text-xs text-muted-foreground">
        No agents configured. Add one in Settings → Agents.
      </div>
    );
  }

  return (
    <CommandList
      isLoading={isLoading && !!skillsPath}
      loadingMessage="Loading skills…"
      isEmpty={filteredAgents.length === 0}
      emptyMessage="No agents match your search"
      maxHeight={280}
    >
      {filteredAgents.map((agent, i) => (
        <CommandItem
          key={agent.id}
          ref={i === selectedIndex ? selectedItemRef : undefined}
          isSelected={i === selectedIndex}
          icon={<Bot size={12} />}
          label={highlightMatch(agent.name, query)}
          description={
            agent.description
              ? `${agent.description} · ${agent.skills.length} skill${agent.skills.length !== 1 ? "s" : ""}`
              : `${agent.skills.length} skill${agent.skills.length !== 1 ? "s" : ""}`
          }
          onClick={() => handleSelect(agent)}
          onMouseEnter={() => setSelectedIndex(i)}
        />
      ))}
    </CommandList>
  );
}

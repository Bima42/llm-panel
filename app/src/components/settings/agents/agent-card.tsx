import { Pencil, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { useChatStore, useSettingsStore } from "@/providers/store-provider";
import type { AgentConfig } from "@/types/TSettings";

interface AgentCardProps {
  agent: AgentConfig;
  onEdit: (agent: AgentConfig) => void;
  onDelete: (agent: AgentConfig) => void;
}

export function AgentCard({ agent, onEdit, onDelete }: AgentCardProps) {
  const openRouterModels = useChatStore((state) => state.models);
  const customModels = useSettingsStore(
    (state) => state.settings?.customModels ?? [],
  );

  const resolvedModelName = useMemo(() => {
    const allModels = [...customModels, ...openRouterModels];
    return allModels.find((m) => m.id === agent.modelId)?.name ?? agent.modelId;
  }, [agent.modelId, customModels, openRouterModels]);

  return (
    <div className="flex items-start justify-between px-3 py-3 group">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{agent.name}</p>
        {agent.description && (
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
            {agent.description}
          </p>
        )}
        <p className="text-xs text-muted-foreground mt-1">
          {resolvedModelName}
        </p>
        {agent.skills.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {agent.skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center px-1.5 py-0.5 rounded text-xs bg-muted text-muted-foreground font-mono"
              >
                {skill}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0 ml-4 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button
          variant="ghost"
          size="custom"
          onClick={() => onEdit(agent)}
          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent [&_svg]:size-3.5"
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="custom"
          onClick={() => onDelete(agent)}
          className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-accent [&_svg]:size-3.5"
        >
          <Trash2 />
        </Button>
      </div>
    </div>
  );
}

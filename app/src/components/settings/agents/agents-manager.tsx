import { useEffect, useState } from "react";
import { ConfirmationDialog } from "@/components/dialog/dialog-confirmation";
import { Button } from "@/components/ui/button";
import { useSettingsStore } from "@/providers/store-provider";
import type { AgentConfig } from "@/types/TSettings";
import { AgentCard } from "./agent-card";
import { AgentDialog } from "./dialog-agent";

export function AgentsManager() {
  const { settings, loadSettings, addAgent, updateAgent, deleteAgent } =
    useSettingsStore((state) => state);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<AgentConfig | undefined>(
    undefined,
  );
  const [deletingAgent, setDeletingAgent] = useState<AgentConfig | null>(null);

  useEffect(() => {
    if (!settings) {
      loadSettings();
    }
  }, [settings, loadSettings]);

  const handleAdd = () => {
    setEditingAgent(undefined);
    setIsFormOpen(true);
  };

  const handleEdit = (agent: AgentConfig) => {
    setEditingAgent(agent);
    setIsFormOpen(true);
  };

  const handleSave = async (agent: Omit<AgentConfig, "id">) => {
    if (editingAgent) {
      await updateAgent(editingAgent.id, agent);
    } else {
      await addAgent(agent);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingAgent) return;
    await deleteAgent(deletingAgent.id);
    setDeletingAgent(null);
  };

  if (!settings) {
    return <div className="h-10 w-full animate-pulse bg-muted rounded" />;
  }

  const agents = settings.agents ?? [];

  return (
    <div className="space-y-2">
      {agents.length === 0 ? (
        <div className="rounded-md border border-border bg-muted/40 px-3 py-4 text-sm text-muted-foreground italic text-center">
          No agents configured.
        </div>
      ) : (
        <div className="rounded-md border border-border bg-muted/40 divide-y divide-border">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              onEdit={handleEdit}
              onDelete={setDeletingAgent}
            />
          ))}
        </div>
      )}

      <Button variant="secondary" onClick={handleAdd}>
        Add agent
      </Button>

      <AgentDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSave={handleSave}
        initialAgent={editingAgent}
      />

      <ConfirmationDialog
        isOpen={!!deletingAgent}
        onClose={() => setDeletingAgent(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Agent?"
        description={
          <>
            Are you sure you want to delete{" "}
            <strong>{deletingAgent?.name}</strong>?
            <br />
            This action cannot be undone.
          </>
        }
        confirmButtonText="Delete"
      />
    </div>
  );
}

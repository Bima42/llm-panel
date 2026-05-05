import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ConfirmationDialog } from "@/components/dialog/dialog-confirmation";
import { ConfigurationDialog } from "@/components/dialog/dialog-configuration";
import { Button } from "@/components/ui/button";
import { useChatStore, useSettingsStore } from "@/providers/store-provider";
import type { ConversationConfig } from "@/types/TSettings";

// ---------------------------------------------------------------------------
// ConfigurationCard
// ---------------------------------------------------------------------------

interface ConfigurationCardProps {
  config: ConversationConfig;
  onEdit: (config: ConversationConfig) => void;
  onDelete: (config: ConversationConfig) => void;
}

function ConfigurationCard({
  config,
  onEdit,
  onDelete,
}: ConfigurationCardProps) {
  const openRouterModels = useChatStore((state) => state.models);
  const customModels = useSettingsStore(
    (state) => state.settings?.customModels ?? [],
  );

  const resolvedModelName = useMemo(() => {
    const allModels = [...customModels, ...openRouterModels];
    return (
      allModels.find((m) => m.id === config.modelId)?.name ?? config.modelId
    );
  }, [config.modelId, customModels, openRouterModels]);

  return (
    <div className="flex items-start justify-between px-3 py-3 group">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{config.name}</p>
        {config.description && (
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
            {config.description}
          </p>
        )}
        <p className="text-xs text-muted-foreground mt-1">
          {resolvedModelName}
        </p>
        {config.skills.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {config.skills.map((skill) => (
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
          onClick={() => onEdit(config)}
          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent [&_svg]:size-3.5"
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="custom"
          onClick={() => onDelete(config)}
          className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-accent [&_svg]:size-3.5"
        >
          <Trash2 />
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ConfigurationSettings — SettingsComponent registered on the configuration command
// ---------------------------------------------------------------------------

export function ConfigurationSettings() {
  const {
    settings,
    loadSettings,
    addConfiguration,
    updateConfiguration,
    deleteConfiguration,
  } = useSettingsStore((state) => state);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<
    ConversationConfig | undefined
  >(undefined);
  const [deletingConfig, setDeletingConfig] =
    useState<ConversationConfig | null>(null);

  useEffect(() => {
    if (!settings) {
      loadSettings();
    }
  }, [settings, loadSettings]);

  const handleAdd = () => {
    setEditingConfig(undefined);
    setIsFormOpen(true);
  };

  const handleEdit = (config: ConversationConfig) => {
    setEditingConfig(config);
    setIsFormOpen(true);
  };

  const handleSave = async (config: Omit<ConversationConfig, "id">) => {
    if (editingConfig) {
      await updateConfiguration(editingConfig.id, config);
    } else {
      await addConfiguration(config);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingConfig) return;
    await deleteConfiguration(deletingConfig.id);
    setDeletingConfig(null);
  };

  if (!settings) {
    return <div className="h-10 w-full animate-pulse bg-muted rounded" />;
  }

  const configurations = settings.configurations ?? [];

  return (
    <section>
      <h2 className="text-base font-semibold text-foreground mb-1">
        Configurations
      </h2>
      <p className="text-sm text-muted-foreground mb-3">
        Save named model + skill bundles to quickly configure a conversation.
      </p>

      <div className="space-y-2">
        {configurations.length === 0 ? (
          <div className="rounded-md border border-border bg-muted/40 px-3 py-4 text-sm text-muted-foreground italic text-center">
            No configurations saved.
          </div>
        ) : (
          <div className="rounded-md border border-border bg-muted/40 divide-y divide-border">
            {configurations.map((config) => (
              <ConfigurationCard
                key={config.id}
                config={config}
                onEdit={handleEdit}
                onDelete={setDeletingConfig}
              />
            ))}
          </div>
        )}

        <Button variant="secondary" onClick={handleAdd}>
          Add configuration
        </Button>
      </div>

      <ConfigurationDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSave={handleSave}
        initialConfig={editingConfig}
      />

      <ConfirmationDialog
        isOpen={!!deletingConfig}
        onClose={() => setDeletingConfig(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Configuration?"
        description={
          <>
            Are you sure you want to delete{" "}
            <strong>{deletingConfig?.name}</strong>?
            <br />
            This action cannot be undone.
          </>
        }
        confirmButtonText="Delete"
      />
    </section>
  );
}

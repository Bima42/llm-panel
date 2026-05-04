import { AgentsManager } from "./agents-manager";

export function AgentsSection() {
  return (
    <section>
      <h2 className="text-base font-semibold text-foreground mb-1">Agents</h2>
      <p className="text-sm text-muted-foreground mb-3">
        Save named model + skill bundles to quickly configure a conversation.
      </p>
      <AgentsManager />
    </section>
  );
}

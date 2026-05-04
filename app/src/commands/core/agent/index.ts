import type { Command } from "@/commands/types";
import { AgentDropdown } from "./agent-dropdown";

export const agentCommand: Command = {
  type: "core",
  name: "agent",
  description: "Activate an agent: switch model and insert skill folders",
  icon: "Bot",
  DropdownComponent: AgentDropdown,
};

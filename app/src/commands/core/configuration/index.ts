import type { Command } from "@/commands/types";
import { ConfigurationDropdown } from "./configuration-dropdown";
import { ConfigurationSettings } from "./configuration-settings";

export const configurationCommand: Command = {
  type: "core",
  name: "configuration",
  description:
    "Activate a configuration: switch model and insert skill folders",
  icon: "Bot",
  DropdownComponent: ConfigurationDropdown,
  SettingsComponent: ConfigurationSettings,
};

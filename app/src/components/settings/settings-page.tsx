import { Link } from "@tanstack/react-router";
import {
  Bot,
  Cpu,
  Home,
  type LucideIcon,
  SlidersHorizontal,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SimpleButton } from "@/components/ui/simple-button";
import { cn } from "@/lib/utils";
import { useTheme } from "@/providers/theme-provider";
import { OpenRouterApiKeyManager } from "./api-key";
import { AppearanceSwitcher } from "./appearance-switcher";
import { AgentsSection } from "./agents/agents-section";
import { CommandsSection } from "./commands/commands-section";
import { CustomModelsManager } from "./custom-models";

type Section = "general" | "models" | "agents" | "commands";

interface NavItem {
  id: Section;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "models", label: "Models", icon: Bot },
  { id: "agents", label: "Agents", icon: Cpu },
  { id: "commands", label: "Commands", icon: Terminal },
];

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [activeSection, setActiveSection] = useState<Section>("general");

  return (
    <div className="h-full flex flex-col bg-background text-foreground">
      <header className="flex-shrink-0 px-4 py-3 flex items-center gap-4 border-b border-border">
        <Link to="/">
          <SimpleButton icon={Home} label="Back to chat" size="md" />
        </Link>
        <h1 className="text-lg font-semibold">Settings</h1>
      </header>

      <div className="flex-1 flex min-h-0">
        <nav className="flex-shrink-0 w-48 border-r border-border p-2 flex flex-col gap-0.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              onClick={() => setActiveSection(id)}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors w-full text-left",
                activeSection === id
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent",
              )}
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              {label}
            </button>
          ))}
        </nav>

        <div className="flex-1 min-w-0 min-h-0">
          <ScrollArea className="h-full">
            <div className="p-8 space-y-8 max-w-2xl">
              {activeSection === "general" && (
                <AppearanceSwitcher
                  theme={theme}
                  onAppearanceChange={setTheme}
                />
              )}
              {activeSection === "models" && (
                <>
                  <OpenRouterApiKeyManager />
                  <CustomModelsManager />
                </>
              )}
              {activeSection === "agents" && <AgentsSection />}
              {activeSection === "commands" && <CommandsSection />}
            </div>
          </ScrollArea>
        </div>
      </div>
    </div>
  );
}

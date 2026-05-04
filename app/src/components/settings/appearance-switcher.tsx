import { Monitor, Moon, Sun } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Settings } from "@/types/TSettings";

type AppearanceSwitcherProps = {
  theme: Settings["appearance"];
  onAppearanceChange: (value: Settings["appearance"]) => void;
};

export function AppearanceSwitcher({ theme, onAppearanceChange }: AppearanceSwitcherProps) {
  return (
    <section>
      <h2 className="text-base font-semibold text-foreground mb-1">Appearance</h2>
      <p className="text-sm text-muted-foreground mb-3">Choose how the application looks.</p>
      <Tabs
        value={theme}
        onValueChange={(value) => onAppearanceChange(value as Settings["appearance"])}
        className="w-fit"
      >
        <TabsList className="bg-secondary p-1 rounded-lg">
          <TabsTrigger
            value="system"
            className="data-[state=active]:bg-background data-[state=active]:shadow-md rounded-md"
          >
            <Monitor className="mr-2 h-4 w-4" />
            System
          </TabsTrigger>
          <TabsTrigger
            value="light"
            className="data-[state=active]:bg-background data-[state=active]:shadow-md rounded-md"
          >
            <Sun className="mr-2 h-4 w-4" />
            Light
          </TabsTrigger>
          <TabsTrigger
            value="dark"
            className="data-[state=active]:bg-background data-[state=active]:shadow-md rounded-md"
          >
            <Moon className="mr-2 h-4 w-4" />
            Dark
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </section>
  );
}

import * as LucideIcons from "lucide-react";
import * as React from "react";

export function getIconComponent(iconName: string, size: number = 14): React.ReactNode {
  if (!iconName) {
    return React.createElement(LucideIcons.File, { size });
  }

  const IconComponent = (LucideIcons as any)[iconName];

  if (IconComponent && (typeof IconComponent === "function" || typeof IconComponent === "object")) {
    return React.createElement(IconComponent, { size });
  }

  return React.createElement(LucideIcons.File, { size });
}

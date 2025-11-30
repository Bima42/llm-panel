import * as React from "react";
import { cn } from "@/lib/utils";

interface EditableTextProps
  extends Omit<React.ComponentProps<"input">, "onChange"> {
  value: string;
  onChange: (value: string) => void;
  onCommit?: () => void;
}

function EditableText({
  value,
  onChange,
  onCommit,
  className,
  ...props
}: EditableTextProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur();
    }
  };

  const handleBlur = () => {
    onCommit?.();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
  };

  return (
    <input
      type="text"
      value={value}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      className={cn(
        "text-foreground bg-transparent",
        "border border-transparent focus:border-border",
        "outline-none",
        "placeholder:text-muted-foreground",
        "hover:bg-accent",
        "px-1.5 py-0.5 rounded",
        "transition-all cursor-text",
        className
      )}
      {...props}
    />
  );
}

export { EditableText };
export type { EditableTextProps };
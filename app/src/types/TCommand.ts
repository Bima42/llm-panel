/**
 * Definition of a Custom Command loaded from the commands/ folder.
 * Each command has a manifest.json with this structure.
 */
export interface CommandManifest {
    name: string;           // Unique identifier: "crawl", "summarize", etc.
    description: string;    // Short description for UI: "Download a webpage and convert it to Markdown"
    icon: string;           // Lucide icon name in PascalCase: "Globe", "Terminal", "FileText"
    executable: string;     // Command to execute: "python3 crawl.py"
    inputs: CommandInput[]; // List of input parameters
}

/**
 * Input parameter definition for a Custom Command.
 * Defines how to build CLI arguments.
 */
export interface CommandInput {
    key: string;            // Internal key: "url"
    label: string;          // Display label: "URL"
    type: 'text' | 'select' | 'checkbox';
    required?: boolean;
    default?: string;
    options?: string[];     // For type: 'select'
}

/**
 * Registered command in the global registry.
 * Can be either a Core Command (built-in) or a Custom Command (user script).
 */
export interface RegisteredCommand {
    type: 'core' | 'custom';
    name: string;           // Unique identifier: "file", "tree", "crawl"
    description: string;    // Short description for UI
    icon: string;           // Lucide icon name in PascalCase: "File", "GitGraph", "Globe"
    manifest?: CommandManifest; // Full manifest (only for custom commands)
}
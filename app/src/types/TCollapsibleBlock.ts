/**
 * Represents a collapsible block section in the editor.
 * 
 * This is a generic structure used for any collapsible content:
 * - Slash command outputs (file, tree, custom commands)
 * - AI reasoning blocks
 * - Tool call results
 * - User annotations
 * 
 * Stored in the database alongside the chat text to preserve
 * the structure when reloading chats.
 */
export interface CollapsibleBlockSection {
    /**
     * Text range occupied by this block in the chat text.
     */
    range: {
        start: number;
        end: number;
    };

    /**
     * Lucide icon name in PascalCase.
     * Examples: "File", "Globe", "GitGraph", "Brain", "Terminal"
     * 
     * Used to render the icon in the block header.
     */
    icon: string;

    /**
     * Block label displayed in the header.
     * Examples: "app.tsx", "crawl", "Tree", "reasoning"
     * 
     * Displayed as: "ICON LABEL: METADATA"
     */
    label: string;

    /**
     * Additional metadata displayed in the header.
     * Examples: "/src/app.tsx", "https://example.com", "/path/to/project"
     * 
     * The exact format depends on the block type:
     * - File blocks: full file path
     * - Tree blocks: root directory path
     * - Custom commands: typically the first input value (URL, path, etc.)
     */
    metadata: string;
}
import { LexicalEditor, $getSelection, $isRangeSelection, $createParagraphNode, $createTextNode } from 'lexical';
import { $createSlashCommandOutputNode } from '@/editor/nodes/slash-command-output-node';

export const FENCES_PATTERN = '```';

/**
 * Inserts a generic SlashCommandOutputNode with standard Markdown wrapping.
 * Structure:
 * [Node Header]
 * ```fenceInfo (default: md metadata)
 * content
 * ```
 *
 * @param editor LexicalEditor instance
 * @param type The internal node type (e.g., 'file', 'tree', 'crawl')
 * @param metadata The metadata string for the node (e.g., file path, URL)
 * @param content The text content to go inside the block
 * @param fenceInfo Optional override for the markdown code fence line (e.g., "ts src/file.ts"). Defaults to "md ${metadata}"
 * @param extension Optional file extension for syntax highlighting
 * @param icon Optional Lucide icon name in PascalCase (e.g., "Globe", "Terminal"). Used for Custom Commands.
 */
export function insertSlashCommandOutput(
    editor: LexicalEditor,
    type: string,
    metadata: string,
    content: string,
    fenceInfo?: string,
    extension?: string,
    icon?: string
) {
    editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return;

        const node = $createSlashCommandOutputNode(type, metadata, extension, true, icon);

        // 1. Wrapper Start: ```fenceInfo
        const startNode = $createParagraphNode();
        const fenceText = fenceInfo || `md ${metadata}`;
        startNode.append($createTextNode(`\`\`\`${fenceText}`));
        node.append(startNode);

        // 2. Content
        const lines = content.split('\n');
        lines.forEach((line) => {
            const p = $createParagraphNode();
            p.append($createTextNode(line));
            node.append(p);
        });

        // 3. Wrapper End: ```
        const endNode = $createParagraphNode();
        endNode.append($createTextNode(FENCES_PATTERN));
        node.append(endNode);

        // Insert node followed by a clean paragraph to continue typing
        selection.insertNodes([node, $createParagraphNode()]);
    });
}
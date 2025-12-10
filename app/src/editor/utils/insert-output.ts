import { LexicalEditor, $getSelection, $isRangeSelection, $createParagraphNode, $createTextNode } from 'lexical';
import { $createSlashCommandOutputNode } from '@/editor/nodes/slash-command-output-node';

export const FENCES_PATTERN = '```';

/**
 * Inserts a generic SlashCommandOutputNode with standard Markdown wrapping.
 * Structure:
 * [Node Header]
 * ```fenceInfo (default: type metadata)
 * content
 * ```
 *
 * @param editor LexicalEditor instance
 * @param type The internal node type (e.g., 'file', 'tree')
 * @param metadata The metadata string for the node (e.g., file path)
 * @param content The text content to go inside the block
 * @param fenceInfo Optional override for the markdown code fence line (e.g., "ts src/file.ts"). Defaults to "${type} ${metadata}"
 * @param extension Optional file extension for syntax highlighting
 */
export function insertSlashCommandOutput(
    editor: LexicalEditor,
    type: string,
    metadata: string,
    content: string,
    fenceInfo?: string,
    extension?: string
) {
    editor.update(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return;

        const node = $createSlashCommandOutputNode(type, metadata, extension);

        // 1. Wrapper Start: ```fenceInfo
        const startNode = $createParagraphNode();
        const fenceText = fenceInfo || `${type} ${metadata}`;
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

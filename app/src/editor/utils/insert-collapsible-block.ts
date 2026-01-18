import { 
    LexicalEditor, 
    $getSelection, 
    $isRangeSelection, 
    $createParagraphNode, 
    $createTextNode 
} from 'lexical';
import { $createCollapsibleBlockNode } from '@/editor/nodes/collapsible-block-node';

export const FENCES_PATTERN = '```';

/**
 * Inserts a generic CollapsibleBlockNode into the editor.
 * 
 * This function creates a collapsible block with the following structure:
 * 
 * ```
 * CollapsibleBlockNode
 *   ├─ ParagraphNode: "```md METADATA"
 *   ├─ ParagraphNode: "content line 1"
 *   ├─ ParagraphNode: "content line 2"
 *   ├─ ...
 *   └─ ParagraphNode: "```"
 * ```
 * 
 * The block is always wrapped in Markdown fences (```md) regardless of content type.
 * A trailing empty paragraph is inserted after the block to allow continued typing.
 * 
 * @param editor - The Lexical editor instance
 * @param icon - Lucide icon name in PascalCase (e.g., "Globe", "File", "Brain")
 * @param label - Block label (e.g., "crawl", "file", "reasoning")
 * @param metadata - Additional info displayed in header (e.g., URL, file path)
 * @param content - The actual content to display inside the block (Markdown format)
 * 
 */
export function insertCollapsibleBlock(
    editor: LexicalEditor,
    icon: string,
    label: string,
    metadata: string,
    content: string
): void {
    editor.update(() => {
        const selection = $getSelection();
        
        // Guard: Only insert if we have a valid range selection
        if (!$isRangeSelection(selection)) {
            console.warn('[insertCollapsibleBlock] No valid range selection, aborting insert');
            return;
        }

        // 1. Create the CollapsibleBlockNode
        const node = $createCollapsibleBlockNode(icon, label, metadata, true);

        // 2. Add wrapper start: ```md METADATA
        const startNode = $createParagraphNode();
        startNode.append($createTextNode(`${FENCES_PATTERN}md ${metadata}`));
        node.append(startNode);

        // 3. Add content lines
        const lines = content.split('\n');
        lines.forEach((line) => {
            const paragraphNode = $createParagraphNode();
            paragraphNode.append($createTextNode(line));
            node.append(paragraphNode);
        });

        // 4. Add wrapper end: ```
        const endNode = $createParagraphNode();
        endNode.append($createTextNode(FENCES_PATTERN));
        node.append(endNode);

        // 5. Insert the node followed by an empty paragraph
        // The empty paragraph allows the user to continue typing after the block
        const trailingParagraph = $createParagraphNode();
        selection.insertNodes([node, trailingParagraph]);
    });
}
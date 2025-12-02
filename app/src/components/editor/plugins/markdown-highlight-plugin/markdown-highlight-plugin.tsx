import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { TextNode } from 'lexical';

const COLORS = {
    heading: 'oklch(83.3% 0.145 321.434)', // text-fuchsia-300
    list: 'oklch(70.5% 0.213 47.604)', // text-orange-500
    code: 'oklch(72.3% 0.219 149.579)', // text-green-500
    reset: ''
};

export function MarkdownHighlightPlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        if (!editor.hasNodes([TextNode])) {
            throw new Error('MarkdownHighlightPlugin: TextNode not registered on editor');
        }

        return editor.registerNodeTransform(TextNode, (node) => {
            // Safety check: If node is already removed/replaced -> stop.
            if (!node.isAttached()) return;

            const textContent = node.getTextContent();
            const currentStyle = node.getStyle();
            const parent = node.getParent();

            if (node.getType() === 'code-highlight') return;

            // --- HEADINGS (Line Level) ---
            // If the parent paragraph starts with #, color the whole line
            const parentText = parent ? parent.getTextContent() : textContent;
            const isHeading = /^#{1,6}\s/.test(parentText);

            if (isHeading) {
                const targetStyle = `color: ${COLORS.heading}`;
                if (currentStyle !== targetStyle) {
                    node.setStyle(targetStyle);
                }
                // Ensure bold is on for headings (optional based on reqs)
                if (!node.hasFormat('bold')) {
                    node.toggleFormat('bold');
                }
                return;
            } else {
                // If it WAS a heading but isn't anymore (user deleted #), reset.
                if (currentStyle === `color: ${COLORS.heading}`) {
                    node.setStyle(COLORS.reset);
                }
            }

            // --- HELPER: Pattern Matcher ---
            // Returns true if a change was made (to stop processing this tick)
            const handlePattern = (regex: RegExp, targetColor: string | null, format: 'bold' | null): boolean => {
                const match = textContent.match(regex);

                // Case A: Node is currently styled/formatted
                const hasStyle = targetColor ? currentStyle.includes(`color: ${targetColor}`) : false;
                const hasFormat = format ? node.hasFormat(format) : false;
                const isProcessed = targetColor ? hasStyle : hasFormat;

                if (isProcessed) {
                    // If it is styled, but the text NO LONGER matches exactly (e.g. user typed after),
                    // we must reset it. This allows the next pass to re-split correctly.
                    const exactMatch = match && match[0] === textContent && match.index === 0;

                    if (!exactMatch) {
                        if (targetColor) node.setStyle(COLORS.reset);
                        if (format) node.toggleFormat(format);
                        return true;
                    }
                    return false;
                }

                // Case B: Node is NOT styled, but contains a match
                if (match && match.index !== undefined) {
                    const matchStart = match.index;
                    const matchLength = match[0].length;
                    const matchEnd = matchStart + matchLength;

                    // If the match covers the whole node, just style it
                    if (matchStart === 0 && matchLength === textContent.length) {
                        if (targetColor) node.setStyle(`color: ${targetColor}`);
                        if (format) node.toggleFormat(format);
                        return true;
                    }

                    // Otherwise, we split.
                    let targetNode;
                    if (matchStart === 0) {
                        // Match is at start: [Match][Rest]
                        [targetNode] = node.splitText(matchEnd);
                    } else {
                        // Match is in middle/end: [Start][Match] or [Start][Match][End]
                        const [, middleNode] = node.splitText(matchStart);
                        // If there is text after the match, split again
                        if (matchEnd < textContent.length) {
                            [targetNode] = middleNode.splitText(matchLength);
                        } else {
                            targetNode = middleNode;
                        }
                    }

                    if (targetColor) targetNode.setStyle(`color: ${targetColor}`);
                    if (format) targetNode.toggleFormat(format);
                    return true;
                }

                return false;
            };

            // --- LISTS (Start of line only) ---
            // Only check lists if we are the first child
            // Matches "- ", "* ", "+ " at start of string
            if (node.getPreviousSibling() === null) {
                if (handlePattern(/^(\s*[-*+]\s)/, COLORS.list, null)) return;
            }

            // --- INLINE CODE (`...`) ---
            if (handlePattern(/(`[^`]+`)/, COLORS.code, null)) return;

            // --- BOLD (**...**) ---
            if (handlePattern(/(\*\*.*?\*\*)/, null, 'bold')) return;
        });
    }, [editor]);

    return null;
}

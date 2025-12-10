import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { TextNode } from 'lexical';

const COLORS = {
    heading: 'oklch(83.3% 0.145 321.434)', // text-fuchsia-300
    list: 'oklch(70.5% 0.213 47.604)', // text-orange-500
    code: 'oklch(72.3% 0.219 149.579)', // text-green-500
    reset: ''
};

/**
 * A Lexical plugin that applies lightweight Markdown syntax highlighting to TextNodes in real-time.
 *
 * It registers a node transform that:
 * 1. Detects Markdown patterns (Headings, Lists, Inline Code, Bold).
 * 2. Applies line-level styles for Headings.
 * 3. Splits TextNodes when partial matches (like inline code) are found to apply specific styles/formats.
 *
 * Note: This handles visual highlighting only, not structural block conversion.
 */
export function MarkdownHighlightPlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        if (!editor.hasNodes([TextNode])) {
            throw new Error('MarkdownHighlightPlugin: TextNode not registered on editor');
        }

        return editor.registerNodeTransform(TextNode, (node) => {
            if (!node.isAttached()) return;

            const textContent = node.getTextContent();
            const currentStyle = node.getStyle();
            const parent = node.getParent();

            // Avoid infinite loops by ignoring nodes we've already processed/tagged
            if (node.getType() === 'code-highlight') return;

            // --- HEADINGS (Line Level) ---
            const parentText = parent ? parent.getTextContent() : textContent;
            const isHeading = /^#{1,6}\s/.test(parentText);

            if (isHeading) {
                const targetStyle = `color: ${COLORS.heading}`;
                if (currentStyle !== targetStyle) {
                    node.setStyle(targetStyle);
                }
                if (!node.hasFormat('bold')) {
                    node.toggleFormat('bold');
                }
                return;
            } else if (currentStyle === `color: ${COLORS.heading}`) {
                // Reset if it was a heading but the user removed the '#'
                node.setStyle(COLORS.reset);
            }

            /**
             * Scans text for a regex pattern. If found:
             * 1. Checks if already styled; if text changed, resets style.
             * 2. If not styled, splits the node to isolate the match and applies style/format.
             * Returns true if a mutation occurred (stopping the current transform pass).
             */
            const handlePattern = (regex: RegExp, targetColor: string | null, format: 'bold' | null): boolean => {
                const match = textContent.match(regex);

                const hasStyle = targetColor ? currentStyle.includes(`color: ${targetColor}`) : false;
                const hasFormat = format ? node.hasFormat(format) : false;
                const isProcessed = targetColor ? hasStyle : hasFormat;

                if (isProcessed) {
                    // Verify exact match to handle user edits within previously styled nodes
                    const exactMatch = match && match[0] === textContent && match.index === 0;

                    if (!exactMatch) {
                        if (targetColor) node.setStyle(COLORS.reset);
                        if (format) node.toggleFormat(format);
                        return true;
                    }
                    return false;
                }

                if (match && match.index !== undefined) {
                    const matchStart = match.index;
                    const matchLength = match[0].length;
                    const matchEnd = matchStart + matchLength;

                    // Full node match
                    if (matchStart === 0 && matchLength === textContent.length) {
                        if (targetColor) node.setStyle(`color: ${targetColor}`);
                        if (format) node.toggleFormat(format);
                        return true;
                    }

                    // Partial match: Split node to isolate the target text
                    let targetNode;
                    if (matchStart === 0) {
                        [targetNode] = node.splitText(matchEnd);
                    } else {
                        const [, middleNode] = node.splitText(matchStart);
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

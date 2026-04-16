import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { TextNode } from 'lexical';
import { markdownColors } from '@/editor/themes/editor';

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

            if (node.getType() === 'code-highlight') return;

            const parentText = parent ? parent.getTextContent() : textContent;
            const isHeading = /^#{1,6}\s/.test(parentText);

            if (isHeading) {
                const targetStyle = `color: ${markdownColors.heading}`;
                if (currentStyle !== targetStyle) {
                    node.setStyle(targetStyle);
                }
                if (!node.hasFormat('bold')) {
                    node.toggleFormat('bold');
                }
                return;
            } else if (currentStyle === `color: ${markdownColors.heading}`) {
                node.setStyle(markdownColors.reset);
            }

            const handlePattern = (regex: RegExp, targetColor: string | null, format: 'bold' | null): boolean => {
                const match = textContent.match(regex);

                const hasStyle = targetColor ? currentStyle.includes(`color: ${targetColor}`) : false;
                const hasFormat = format ? node.hasFormat(format) : false;
                const isProcessed = targetColor ? hasStyle : hasFormat;

                if (isProcessed) {
                    const exactMatch = match && match[0] === textContent && match.index === 0;
                    if (!exactMatch) {
                        if (targetColor) node.setStyle(markdownColors.reset);
                        if (format) node.toggleFormat(format);
                        return true;
                    }
                    return false;
                }

                if (match && match.index !== undefined) {
                    const matchStart = match.index;
                    const matchLength = match[0].length;
                    const matchEnd = matchStart + matchLength;

                    if (matchStart === 0 && matchLength === textContent.length) {
                        if (targetColor) node.setStyle(`color: ${targetColor}`);
                        if (format) node.toggleFormat(format);
                        return true;
                    }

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

            if (node.getPreviousSibling() === null) {
                if (handlePattern(/^(\s*[-*+]\s)/, markdownColors.list, null)) return;
            }

            if (handlePattern(/(`[^`]+`)/, markdownColors.code, null)) return;

            if (handlePattern(/(\*\*.*?\*\*)/, null, 'bold')) return;
        });
    }, [editor]);

    return null;
}
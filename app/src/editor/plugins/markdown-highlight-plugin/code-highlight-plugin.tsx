import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
    $createLineBreakNode,
    $createTabNode,
    $isLineBreakNode,
    $isTabNode,
    LexicalNode,
    ParagraphNode
} from 'lexical';
import { $createCodeHighlightNode, $isCodeHighlightNode, CodeHighlightNode } from '@/editor/nodes/code-highlight-node';

import Prism, { Token } from 'prismjs';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-markdown';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-bash';
import { $isCodeBlockNode } from '@/editor/nodes/code-block-node';
import { $isSlashCommandOutputNode } from '@/editor/nodes/slash-command-output-node';

const EXTENSION_TO_LANG: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    md: 'markdown',
    json: 'json',
    css: 'css',
    py: 'python',
    sh: 'bash'
};

/**
 * Plugin to highlight code inside CodeBlockNode and FileContentNode using Prism.js
 * It transforms ParagraphNodes inside those nodes to apply syntax highlighting.
 */
export function CodeHighlightPlugin() {
    const [editor] = useLexicalComposerContext();

    useEffect(() => {
        if (!editor.hasNodes([CodeHighlightNode])) {
            throw new Error('CodeHighlightPlugin: CodeHighlightFileNode not registered on editor');
        }

        return editor.registerNodeTransform(ParagraphNode, (node) => {
            const parent = node.getParent();

            // Guard: Must be inside FileContent OR CodeBlock
            const isSlashNode = $isSlashCommandOutputNode(parent);
            const isCodeNode = $isCodeBlockNode(parent);

            if (!isSlashNode && !isCodeNode) return;

            // SKIP highlighting for the fence lines themselves in CodeBlockNode
            if (isCodeNode) {
                const children = parent.getChildren();
                const isFirst = children[0]?.getKey() === node.getKey();
                const isLast = children[children.length - 1]?.getKey() === node.getKey();

                // If it's a fence line, ensure it's clean (no highlight nodes)
                if (isFirst || isLast) {
                    // Optional: Strip existing highlight nodes if they exist
                    return;
                }
            }

            // Determine language
            let language = 'plaintext';
            if (isSlashNode) {
                language = EXTENSION_TO_LANG[parent.__extension] || 'plaintext';
            } else if (isCodeNode) {
                const rawLang = parent.__language;
                language = EXTENSION_TO_LANG[rawLang] || rawLang || 'plaintext';
            }

            const prismGrammar = Prism.languages[language];
            if (!prismGrammar) return;

            const textContent = node.getTextContent();
            if (!textContent) return;

            const tokens = Prism.tokenize(textContent, prismGrammar);
            const newNodes = $mapTokensToLexicalStructure(tokens);

            const currentChildren = node.getChildren();
            const diff = getDiffRange(currentChildren, newNodes);
            const { from, to, nodesForReplacement } = diff;

            if (from !== to || nodesForReplacement.length) {
                node.splice(from, to - from, nodesForReplacement);
            }
        });
    }, [editor]);

    return null;
}

function $mapTokensToLexicalStructure(tokens: Array<string | Token>, type?: string): LexicalNode[] {
    const nodes: LexicalNode[] = [];

    for (const token of tokens) {
        if (typeof token === 'string') {
            const partials = token.split(/(\n|\t)/);
            for (const part of partials) {
                if (part === '\n') {
                    nodes.push($createLineBreakNode());
                } else if (part === '\t') {
                    nodes.push($createTabNode());
                } else if (part.length > 0) {
                    nodes.push($createCodeHighlightNode(part, type));
                }
            }
        } else {
            const { content, type: tokenType } = token;
            if (Array.isArray(content)) {
                nodes.push(...$mapTokensToLexicalStructure(content, tokenType));
            } else if (typeof content === 'string') {
                nodes.push(...$mapTokensToLexicalStructure([content], tokenType));
            }
        }
    }
    return nodes;
}

function getDiffRange(
    prevNodes: Array<LexicalNode>,
    nextNodes: Array<LexicalNode>
): { from: number; nodesForReplacement: Array<LexicalNode>; to: number } {
    let leadingMatch = 0;
    while (leadingMatch < prevNodes.length && leadingMatch < nextNodes.length) {
        if (!isEqual(prevNodes[leadingMatch], nextNodes[leadingMatch])) {
            break;
        }
        leadingMatch++;
    }

    const prevNodesLength = prevNodes.length;
    const nextNodesLength = nextNodes.length;
    const maxTrailingMatch = Math.min(prevNodesLength, nextNodesLength) - leadingMatch;

    let trailingMatch = 0;
    while (trailingMatch < maxTrailingMatch) {
        trailingMatch++;
        if (!isEqual(prevNodes[prevNodesLength - trailingMatch], nextNodes[nextNodesLength - trailingMatch])) {
            trailingMatch--;
            break;
        }
    }

    const from = leadingMatch;
    const to = prevNodesLength - trailingMatch;
    const nodesForReplacement = nextNodes.slice(leadingMatch, nextNodesLength - trailingMatch);

    return { from, nodesForReplacement, to };
}

function isEqual(nodeA: LexicalNode, nodeB: LexicalNode): boolean {
    if ($isCodeHighlightNode(nodeA) && $isCodeHighlightNode(nodeB)) {
        return nodeA.getTextContent() === nodeB.getTextContent() && nodeA.__highlightType === nodeB.__highlightType;
    }
    if ($isTabNode(nodeA) && $isTabNode(nodeB)) return true;
    if ($isLineBreakNode(nodeA) && $isLineBreakNode(nodeB)) return true;

    // Si c'est un TextNode standard vs CodeHighlightNode, c'est différent
    // (car on veut upgrader le standard vers le highlight)
    return false;
}

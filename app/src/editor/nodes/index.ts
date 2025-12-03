import type { Klass, LexicalNode } from 'lexical';
import { MarkNode } from '@lexical/mark';
import { HorizontalRuleNode } from '@lexical/extension';
import { MessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { FolderContentNode } from '@/editor/nodes/folder-node';
import { CodeHighlightNode } from '@/editor/nodes/code-highlight-node';
import { CodeBlockNode } from '@/editor/nodes/code-block-node';
import { SlashCommandOutputNode } from '@/editor/nodes/slash-command-output-node';

const nodes: Array<Klass<LexicalNode>> = [
    HorizontalRuleNode,
    MarkNode,
    MessageBadgeNode,
    FolderContentNode,
    SlashCommandOutputNode,
    CodeHighlightNode,
    CodeBlockNode
];

export default nodes;

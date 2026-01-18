import type { Klass, LexicalNode } from 'lexical';
import { MarkNode } from '@lexical/mark';
import { HorizontalRuleNode } from '@lexical/extension';
import { MessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { FolderContentNode } from '@/editor/nodes/folder-node';
import { CodeHighlightNode } from '@/editor/nodes/code-highlight-node';
import { CodeBlockNode } from '@/editor/nodes/code-block-node';
import { CollapsibleBlockNode } from '@/editor/nodes/collapsible-block-node';

const nodes: Array<Klass<LexicalNode>> = [
    HorizontalRuleNode,
    MarkNode,
    MessageBadgeNode,
    FolderContentNode,
    CodeHighlightNode,
    CodeBlockNode,
    CollapsibleBlockNode
];

export default nodes;
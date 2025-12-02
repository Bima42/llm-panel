import type { Klass, LexicalNode } from 'lexical';
import { MarkNode } from '@lexical/mark';
import { HorizontalRuleNode } from '@lexical/extension';
import { MessageBadgeNode } from '@/components/editor/nodes/message-badge-node';
import { FileContentNode } from '@/components/editor/nodes/file-node';
import { FolderContentNode } from '@/components/editor/nodes/folder-node';
import { CodeHighlightNode } from '@/components/editor/nodes/code-highlight-node';
import { CodeBlockNode } from '@/components/editor/nodes/code-block-node';

const nodes: Array<Klass<LexicalNode>> = [
    HorizontalRuleNode,
    MarkNode,
    MessageBadgeNode,
    FileContentNode,
    FolderContentNode,
    CodeHighlightNode,
    CodeBlockNode
];

export default nodes;

import type { Klass, LexicalNode } from 'lexical';
import { MarkNode } from '@lexical/mark';
import { HorizontalRuleNode } from '@lexical/extension';
import { MessageBadgeNode } from '@/components/editor/nodes/message-badge-node';
import { FileContentNode } from '@/components/editor/nodes/file-node';
import { FolderContentNode } from '@/components/editor/nodes/folder-node';

const nodes: Array<Klass<LexicalNode>> = [
    HorizontalRuleNode,
    MarkNode,
    MessageBadgeNode,
    FileContentNode,
    FolderContentNode
];

export default nodes;

import type { Klass, LexicalNode } from 'lexical';
import { MarkNode } from '@lexical/mark';
import { HorizontalRuleNode } from '@lexical/extension';
import { MessageBadgeNode } from '@/components/editor/nodes/message-badge-node';
import { FileContentNode } from '@/components/editor/nodes/file-node';

const nodes: Array<Klass<LexicalNode>> = [HorizontalRuleNode, MarkNode, MessageBadgeNode, FileContentNode];

export default nodes;

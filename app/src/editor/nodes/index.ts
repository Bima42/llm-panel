import { Klass, LexicalNode } from 'lexical';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { CodeBlockNode } from '@/editor/nodes/code-block-node';
import { CodeHighlightNode } from '@/editor/nodes/code-highlight-node';
import { CollapsibleNode } from '@/editor/nodes/collapsible/collapsible-node';
import { MessageBadgeNode } from '@/editor/nodes/message-badge-node';
import { ImageNode } from '@/editor/nodes/image-node';

const nodes: Array<Klass<LexicalNode>> = [
    HorizontalRuleNode,
    CodeBlockNode,
    CodeHighlightNode,
    CollapsibleNode,
    MessageBadgeNode,
    ImageNode
];

export default nodes;
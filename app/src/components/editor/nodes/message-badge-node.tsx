import { DecoratorNode, NodeKey, LexicalNode, SerializedLexicalNode, Spread } from 'lexical';
import { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { MessageRole } from '@/types/TMessage';

export type SerializedMessageBadgeNode = Spread<
    {
        role: MessageRole;
        messageId: string;
    },
    SerializedLexicalNode
>;

export class MessageBadgeNode extends DecoratorNode<ReactNode> {
    __role: MessageRole;
    __messageId: string;

    static getType(): string {
        return 'message-badge';
    }

    static clone(node: MessageBadgeNode): MessageBadgeNode {
        return new MessageBadgeNode(node.__role, node.__messageId, node.__key);
    }

    constructor(role: MessageRole, messageId: string, key?: NodeKey) {
        super(key);
        this.__role = role;
        this.__messageId = messageId;
    }

    createDOM(): HTMLElement {
        const div = document.createElement('div');
        div.className = 'message-badge-container mb-2 mt-2';
        return div;
    }

    updateDOM(): false {
        return false;
    }

    static importJSON(serializedNode: SerializedMessageBadgeNode): MessageBadgeNode {
        return $createMessageBadgeNode(serializedNode.role, serializedNode.messageId);
    }

    exportJSON(): SerializedMessageBadgeNode {
        return {
            role: this.__role,
            messageId: this.__messageId,
            type: 'message-badge',
            version: 1
        };
    }

    decorate(): ReactNode {
        const className =
            this.__role === 'user'
                ? 'rounded-sm text-xs bg-neutral-100 px-1 font-mono text-neutral-500 border-none'
                : 'rounded-sm text-xs bg-neutral-100 px-1 font-mono text-blue-600 dark:text-blue-400 border-none';

        const roleLabel = this.__role === 'user' ? 'You' : 'Agent';
        return (
            <Badge variant="outline" className={className}>
                {roleLabel}
            </Badge>
        );
    }

    getTextContent(): string {
        return '';
    }
}

export function $createMessageBadgeNode(role: MessageRole, messageId: string): MessageBadgeNode {
    return new MessageBadgeNode(role, messageId);
}

export function $isMessageBadgeNode(node: LexicalNode | null | undefined): node is MessageBadgeNode {
    return node instanceof MessageBadgeNode;
}

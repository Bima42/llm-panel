import { DecoratorNode, NodeKey, LexicalNode, SerializedLexicalNode, Spread } from 'lexical';
import { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';

export type SerializedMessageBadgeNode = Spread<
    {
        role: 'user' | 'assistant';
    },
    SerializedLexicalNode
>;

export class MessageBadgeNode extends DecoratorNode<ReactNode> {
    __role: 'user' | 'assistant';

    static getType(): string {
        return 'message-badge';
    }

    static clone(node: MessageBadgeNode): MessageBadgeNode {
        return new MessageBadgeNode(node.__role, node.__key);
    }

    constructor(role: 'user' | 'assistant', key?: NodeKey) {
        super(key);
        this.__role = role;
    }

    createDOM(): HTMLElement {
        const div = document.createElement('div');
        div.className = 'message-badge-container mb-2';
        return div;
    }

    updateDOM(): false {
        return false;
    }

    static importJSON(serializedNode: SerializedMessageBadgeNode): MessageBadgeNode {
        return $createMessageBadgeNode(serializedNode.role);
    }

    exportJSON(): SerializedMessageBadgeNode {
        return {
            role: this.__role,
            type: 'message-badge',
            version: 1
        };
    }

    decorate(): ReactNode {
        const className =
            this.__role === 'user'
                ? 'rounded-sm text-xs bg-neutral-50 font-mono text-neutral-500 border-none'
                : 'rounded-sm text-xs bg-neutral-50 font-mono text-blue-600 dark:text-blue-400 border-none';

        return (
            <Badge variant="outline" className={className}>
                {this.__role.toUpperCase()}
            </Badge>
        );
    }
}

export function $createMessageBadgeNode(role: 'user' | 'assistant'): MessageBadgeNode {
    return new MessageBadgeNode(role);
}

export function $isMessageBadgeNode(node: LexicalNode | null | undefined): node is MessageBadgeNode {
    return node instanceof MessageBadgeNode;
}

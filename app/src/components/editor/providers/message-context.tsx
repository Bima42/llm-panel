import { createContext, useContext, ReactNode } from 'react';
import { MessageMetadata } from '@/types/TMessage';

interface MessageContextType {
    messages: MessageMetadata[];
}

const MessageContext = createContext<MessageContextType | null>(null);

export function MessageProvider({ messages, children }: { messages: MessageMetadata[]; children: ReactNode }) {
    return <MessageContext.Provider value={{ messages }}>{children}</MessageContext.Provider>;
}

export function useMessages() {
    const context = useContext(MessageContext);
    if (!context) {
        throw new Error('useMessages must be used within MessageProvider');
    }
    return context;
}

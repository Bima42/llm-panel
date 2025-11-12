export interface MessageMetadata {
    id: {
        replica_id: number;
        value: number;
    };
    start: number; // byte offset into chat.text where this message begins
    metadata: {
        role: 'user' | 'assistant';
        status: 'Pending' | 'Done' | 'Error';
        timestamp: {
            replica_id: number;
            value: number;
        };
    };
}

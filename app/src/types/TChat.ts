import { MessageMetadata } from './TMessage';
import { SlashCommandOutputSection } from './TSlashCommand';

export interface BaseChat {
    name: string;
    worktree: string;
    model: string;
    fileExclusions: string[];
    text: string;
    messages: MessageMetadata[];
    slash_command_output_sections: SlashCommandOutputSection[];
}

export interface DraftChat extends BaseChat {
}

export interface Chat extends BaseChat {
    id: string;
    createdAt: number;
    updatedAt: number;
}

// Inputs pour l'API
export type CreateChatInput = BaseChat; 
export type UpdateChatInput = Partial<Omit<Chat, 'id' | 'createdAt'>>;
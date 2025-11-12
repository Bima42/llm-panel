import { MessageMetadata } from './TMessage';
import { SlashCommandOutputSection } from './TSlashCommand';

export interface Chat {
    id: string;
    name: string;
    worktree: string;
    model: string;
    createdAt: number;
    updatedAt: number;
    fileExclusions: string[];

    text: string; // entire conversation as plain text
    messages: MessageMetadata[]; // metadata pointers into text
    slash_command_output_sections: SlashCommandOutputSection[];
}

export type CreateChatInput = Omit<Chat, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateChatInput = Partial<Omit<Chat, 'id' | 'createdAt'>>;

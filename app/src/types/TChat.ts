import { MessageMetadata } from './TMessage';
import { CollapsibleBlockSection } from './TCollapsibleBlock';

export interface BaseChat {
    name: string;
    text: string;
    messages: MessageMetadata[];
    collapsible_blocks: CollapsibleBlockSection[];
    fileExclusions: string[];
    worktree?: string;
    model?: string;
}

export interface DraftChat extends BaseChat {
    // Draft chat has no id
}

export interface SavedChat extends BaseChat {
    id: string;
    createdAt: number;
    updatedAt: number;
}

export type Chat = DraftChat | SavedChat;

export interface CreateChatInput {
    name: string;
    text?: string;
    messages?: MessageMetadata[];
    collapsible_blocks?: CollapsibleBlockSection[];
    fileExclusions: string[];
    worktree?: string;
    model?: string;
}

export interface UpdateChatInput {
    name?: string;
    text?: string;
    messages?: MessageMetadata[];
    collapsible_blocks?: CollapsibleBlockSection[];
    fileExclusions?: string[];
    worktree?: string;
    model?: string;
}
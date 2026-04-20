import { MessageMetadata } from './TMessage';
import { CollapsibleBlockSection } from './TCollapsibleBlock';
import { ImageExtension } from '@/editor/utils/image-utils';

export interface ChatImage {
    id: string;
    start: number;
    extension: ImageExtension;
    width: number;
    height: number;
}

export interface BaseChat {
    name: string;
    text: string;
    messages: MessageMetadata[];
    collapsible_blocks: CollapsibleBlockSection[];
    images: ChatImage[];
    fileExclusions: string[];
    worktree?: string;
    model?: string;
}

export interface DraftChat extends BaseChat {}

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
    images?: ChatImage[];
    fileExclusions: string[];
    worktree?: string;
    model?: string;
}

export interface UpdateChatInput {
    name?: string;
    text?: string;
    messages?: MessageMetadata[];
    collapsible_blocks?: CollapsibleBlockSection[];
    images?: ChatImage[];
    fileExclusions?: string[];
    worktree?: string;
    model?: string;
}
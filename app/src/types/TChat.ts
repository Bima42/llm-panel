import { Message } from './TMessage';

export interface Chat {
  id: string;
  name: string;
  worktree: string;
  model: string;
  createdAt: number;
  updatedAt: number;
  fileExclusions: string[];
  messages: Message[];
}

// Type pour la création d'un chat (sans les champs auto-générés)
export type CreateChatInput = Omit<Chat, 'id' | 'createdAt' | 'updatedAt'>;

// Type pour les updates partiels
export type UpdateChatInput = Partial<Omit<Chat, 'id' | 'createdAt'>>;
export interface Prompt {
    id: string;
    name: string;
    content: string;
    createdAt: number;
    updatedAt: number;
  }
  
  // Type pour la création d'un prompt (sans les champs auto-générés)
  export type CreatePromptInput = Omit<Prompt, 'id' | 'createdAt' | 'updatedAt'>;
  
  // Type pour les updates partiels
  export type UpdatePromptInput = Partial<Omit<Prompt, 'id' | 'createdAt'>>;
export interface Message {
  role: string;
  content?: string | null | Record<string, any>[];
  tool_call_id?: string;
  name?: string;
  tool_calls?: Record<string, any>[];
}

export interface SystemMessage extends Message {
  role: 'system';
  content: string;
}

export interface HumanMessage extends Message {
  role: 'user';
  content: string;
}

export interface AIMessage extends Message {
  role: 'assistant';
  tool_calls?: Record<string, any>[];
}

export interface ToolMessage extends Message {
  role: 'tool';
  tool_call_id: string;
  name: string;
}
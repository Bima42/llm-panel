export interface BaseEvent {
  type: string;
  id: string;
}

// --- Event Types ---
export interface AnswerEvent extends BaseEvent {
  type: 'answer';
  content: string;
  tool_calls?: Record<string, any>[];
}

export interface ToolEvent extends BaseEvent {
  type: 'tool';
  tool_id: string;
  name: string;
  arguments: string;
  status: 'start' | 'pending' | 'end' | 'error';
  result?: string;
}

export interface ToolEventStream extends ToolEvent {
  content?: string;
}

export interface UsageEvent extends BaseEvent {
  type: 'usage';
  usage_type: 'tool' | 'chat';
  prompt_tokens: number;
  completion_tokens: number;
  input_cost: number;
  output_cost: number;
  total_cost: number;
}

export interface ErrorEvent extends BaseEvent {
  type: 'error';
  content: string;
}

// Union type for all possible events (ThinkEvent has been removed)
export type AgentEvent =
  | AnswerEvent
  | ToolEvent
  | ToolEventStream
  | UsageEvent
  | ErrorEvent;
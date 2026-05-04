export const DEFAULT_CONTEXT_LENGTH = 1_000_000;

export interface BaseModel {
  id: string;
  name: string;
  contextLength: number;
}

export interface OpenRouterModel extends BaseModel {
  source: "openrouter";
}

export interface CustomModel extends BaseModel {
  source: "custom";
  modelId: string;
  baseUrl: string;
}

export type Model = OpenRouterModel | CustomModel;

export interface CostDetails {
  prompt_tokens: number;
  completion_tokens: number;
  input_cost: number;
  output_cost: number;
  total_cost: number;
}

export interface ModelConfig {
  model_id: string;
  base_url: string;
  api_key?: string;
}

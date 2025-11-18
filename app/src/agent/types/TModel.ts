export interface CostDetails {
  prompt_tokens: number;
  completion_tokens: number;
  input_cost: number;
  output_cost: number;
  total_cost: number;
}

export class ModelConfig {
  model_id: string;
  input_price_per_m: number;
  output_price_per_m: number;
  api_key?: string;
  base_url: string;

  constructor({
    model_id,
    input_price_per_m,
    output_price_per_m,
    api_key,
    base_url = 'https://openrouter.ai/api/v1',
  }: {
    model_id: string;
    input_price_per_m: number;
    output_price_per_m: number;
    api_key?: string;
    base_url?: string;
  }) {
    this.model_id = model_id;
    this.input_price_per_m = input_price_per_m;
    this.output_price_per_m = output_price_per_m;
    this.base_url = base_url;
    this.api_key = api_key; // In a real app, this would come from env vars
  }

  calculateCost(
    prompt_tokens: number,
    completion_tokens: number
  ): CostDetails {
    const input_cost = (prompt_tokens / 1_000_000) * this.input_price_per_m;
    const output_cost =
      (completion_tokens / 1_000_000) * this.output_price_per_m;
    const total_cost = input_cost + output_cost;

    return {
      prompt_tokens,
      completion_tokens,
      input_cost,
      output_cost,
      total_cost,
    };
  }
}
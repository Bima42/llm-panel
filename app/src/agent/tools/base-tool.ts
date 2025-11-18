import { tool, StructuredTool } from '@langchain/core/tools';
import { z, AnyZodObject } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { CostDetails } from '../types/TModel';

/**
 * The simplest possible TypeScript equivalent of the Python BaseTool.
 * It mirrors the Python version's structure and behavior.
 */
export class BaseTool<T extends AnyZodObject = AnyZodObject> {
  public tool: StructuredTool<T>;
  public is_streaming: boolean;
  public cost_details: CostDetails | null = null;
  public result: any | null = null;

  constructor({
    name,
    description,
    schema,
    func,
    is_streaming = false,
  }: {
    name: string;
    description: string;
    schema: T;
    func: (input: z.infer<T>) => any;
    is_streaming?: boolean;
  }) {
    // We create the LangChain tool object here, just like in Python's __init__
    this.tool = tool(func, { name, description, schema });
    this.is_streaming = is_streaming;
  }

  /**
   * Generates the JSON Schema for the tool, compatible with OpenAI/OpenRouter.
   * This is the equivalent of `args_schema.model_json_schema()` in Python.
   */
  public toSchema(): Record<string, any> {
    return {
      type: 'function',
      function: {
        name: this.tool.name,
        description: this.tool.description,
        parameters: zodToJsonSchema(this.tool.schema),
      },
    };
  }

  /**
   * Invokes the tool with the given arguments.
   * Mirrors the Python `invoke` method logic.
   */
  public async invoke(args: string | Record<string, any>): Promise<any> {
    let parsedArgs = args;
    if (typeof args === 'string') {
      try {
        parsedArgs = JSON.parse(args);
      } catch (e) {
        // If it's not a JSON string, we can't do much. The LLM
        // is expected to provide a JSON string for object arguments.
        // We'll let it pass through and let the tool's schema validation handle it.
      }
    }

    // We invoke the internal LangChain tool.
    // The `as any` bypasses a complex and overly strict type signature from LangChain.
    // We know at runtime that `parsedArgs` is the correct shape for the tool's schema.
    const result = await this.tool.invoke(parsedArgs as any);
    this.result = result;
    return result;
  }
}
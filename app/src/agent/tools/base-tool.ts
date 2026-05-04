import { type StructuredTool, tool } from "@langchain/core/tools";
import type { AnyZodObject, z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import type { CostDetails } from "@/types/TModel";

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
    this.tool = tool(func, { name, description, schema });
    this.is_streaming = is_streaming;
  }

  public toSchema(): Record<string, any> {
    return {
      type: "function",
      function: {
        name: this.tool.name,
        description: this.tool.description,
        parameters: zodToJsonSchema(this.tool.schema),
      },
    };
  }

  public async invoke(args: string | Record<string, any>): Promise<any> {
    let parsedArgs = args;
    if (typeof args === "string") {
      try {
        parsedArgs = JSON.parse(args);
      } catch (e) {}
    }

    const result = await this.tool.invoke(parsedArgs as any);
    this.result = result;
    return result;
  }
}

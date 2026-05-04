import type { BaseTool } from "./tools/base-tool";
import type { BaseEvent, ErrorEvent, ToolEvent, ToolEventStream, UsageEvent } from "./types/TEvent";
import type { ToolCall } from "./types/TTools";

export class ToolsEngine {
  private tools: BaseTool[];

  constructor(tools: BaseTool[]) {
    this.tools = tools;
  }

  public async *execute(tool_calls: ToolCall[]): AsyncGenerator<BaseEvent, void, unknown> {
    for (const tool_call of tool_calls) {
      const matching_tool = this._findMatchingTool(tool_call.name);
      if (matching_tool) {
        try {
          if (matching_tool.is_streaming) {
            yield* this._executeStreamingTool(tool_call, matching_tool);
          } else {
            yield* this._executeStandardTool(tool_call, matching_tool);
          }
        } catch (e: any) {
          yield* this._handleToolError(tool_call, e.message);
        }
      } else {
        yield* this._handleToolNotFound(tool_call);
      }
    }
  }

  private _findMatchingTool(tool_name: string): BaseTool | undefined {
    return this.tools.find((tool) => tool.tool.name === tool_name);
  }

  private async *_executeStandardTool(
    tool_call: ToolCall,
    tool: BaseTool,
  ): AsyncGenerator<BaseEvent, void, unknown> {
    yield {
      type: "tool",
      id: tool_call.id,
      tool_id: tool_call.tool_id,
      name: tool_call.name,
      arguments: tool_call.arguments_str,
      status: "start",
    } as ToolEvent;

    tool_call.parseArguments();
    const result = await tool.invoke(tool_call.arguments || {});
    tool_call.setResult(result);

    yield {
      type: "tool",
      id: tool_call.id,
      tool_id: tool_call.tool_id,
      name: tool_call.name,
      arguments: tool_call.arguments_str,
      status: "end",
      result: tool_call.result_str,
    } as ToolEvent;

    if (tool.cost_details) {
      yield {
        type: "usage",
        id: tool_call.id,
        usage_type: "tool",
        ...tool.cost_details,
      } as UsageEvent;
    }
  }

  private async *_executeStreamingTool(
    tool_call: ToolCall,
    tool: BaseTool,
  ): AsyncGenerator<BaseEvent, void, unknown> {
    yield {
      type: "tool",
      id: tool_call.id,
      tool_id: tool_call.tool_id,
      name: tool_call.name,
      arguments: tool_call.arguments_str,
      status: "start",
    } as ToolEvent;

    tool_call.parseArguments();
    const stream_generator = await tool.invoke(tool_call.arguments || {});

    // Assuming invoke for streaming tool returns an async generator
    for await (const chunk of stream_generator) {
      yield {
        type: "tool",
        id: tool_call.id,
        tool_id: tool_call.tool_id,
        name: tool_call.name,
        arguments: tool_call.arguments_str,
        status: "pending",
        content: chunk,
      } as ToolEventStream;
    }
    tool_call.setResult(tool.result);

    yield {
      type: "tool",
      id: tool_call.id,
      tool_id: tool_call.tool_id,
      name: tool_call.name,
      arguments: tool_call.arguments_str,
      status: "end",
      result: tool_call.result_str,
    } as ToolEvent;

    if (tool.cost_details) {
      yield {
        type: "usage",
        id: tool_call.id,
        usage_type: "tool",
        ...tool.cost_details,
      } as UsageEvent;
    }
  }

  private async *_handleToolError(
    tool_call: ToolCall,
    error_message: string,
  ): AsyncGenerator<BaseEvent, void, unknown> {
    const error_result = `Error executing tool ${tool_call.name}: ${error_message}`;
    tool_call.setResult(error_result);
    yield {
      type: "tool",
      id: tool_call.id,
      tool_id: tool_call.tool_id,
      name: tool_call.name,
      arguments: tool_call.arguments_str,
      status: "error",
      result: tool_call.result_str,
    } as ToolEvent;

    yield {
      type: "error",
      id: `error_${tool_call.tool_id}`,
      content: error_result,
    } as ErrorEvent;
  }

  private async *_handleToolNotFound(
    tool_call: ToolCall,
  ): AsyncGenerator<BaseEvent, void, unknown> {
    const error_result = `Tool ${tool_call.name} not found`;
    tool_call.setResult(error_result);

    yield {
      type: "tool",
      id: tool_call.id,
      tool_id: tool_call.tool_id,
      name: tool_call.name,
      arguments: tool_call.arguments_str,
      status: "error",
      result: tool_call.result_str,
    } as ToolEvent;

    yield {
      type: "error",
      id: `error_tool_not_found_${tool_call.tool_id}`,
      content: error_result,
    } as ErrorEvent;
  }
}

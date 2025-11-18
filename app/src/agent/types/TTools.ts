import { ToolMessage } from './TMessage';

// --- Tooling ---
export class ToolCall {
  tool_id: string;
  id: string;
  name: string;
  arguments_str: string;
  arguments: Record<string, any> | null = null;
  result_str: string | null = null;
  result: any | null = null;

  constructor(tool_id: string, id = '', name = '', arguments_str = '') {
    this.tool_id = tool_id || `call_${Math.random().toString(36).substring(2)}`;
    this.id = id;
    this.name = name;
    this.arguments_str = arguments_str;
  }

  parseArguments() {
    if (this.arguments_str && !this.arguments) {
      try {
        this.arguments = JSON.parse(this.arguments_str);
      } catch (e) {
        this.arguments = {};
      }
    }
  }

  setResult(result: any) {
    if (result === undefined || result === null) {
      this.result = '';
      this.result_str = '';
    } else {
      this.result = result;
      this.result_str =
        typeof result === 'object' ? JSON.stringify(result) : String(result);
    }
  }

  toMessage(): ToolMessage {
    return {
      role: 'tool',
      tool_call_id: this.tool_id,
      name: this.name,
      content: this.result_str ?? '',
    };
  }
}
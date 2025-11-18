```python
import json
from typing import Optional, Any, Dict, Union, Callable
from pydantic import BaseModel, Field, ConfigDict
from langchain_core.tools import tool, BaseTool as LangChainBaseTool
from model_config import CostDetails

class BaseTool(BaseModel):
    """Base class for tools that can be used with LLM models."""
    
    tool: LangChainBaseTool = Field()
    is_streaming: bool = Field(default=False)
    cost_details: Optional[CostDetails] = Field(default=None)
    result: Optional[str] = Field(default=None)
    
    model_config = ConfigDict(arbitrary_types_allowed=True)
    
    def __init__(self, func: Callable, **kwargs):
        tool_obj = tool(func)
        super().__init__(tool=tool_obj, **kwargs)
    
    def to_schema(self) -> Dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.tool.name,
                "description": self.tool.description,
                "parameters": self.tool.args_schema.model_json_schema()
            }
        }
    
    def invoke(self, args: Union[str, Dict]):
        if isinstance(args, str):
            try:
                args = json.loads(args)
            except json.JSONDecodeError:
                pass
        
        result = self.tool.invoke(args)
        self.result = result
        return result
```

all docs here : `instructions/docs/langchain/langchain-tools`
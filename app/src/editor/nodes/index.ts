import { HorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode";
import type { Klass, LexicalNode } from "lexical";
import { CodeBlockNode } from "@/editor/nodes/code-block-node";
import { CodeHighlightNode } from "@/editor/nodes/code-highlight-node";
import { CollapsibleNode } from "@/editor/nodes/collapsible/collapsible-node";
import { ImageNode } from "@/editor/nodes/image-node";
import { MessageBadgeNode } from "@/editor/nodes/message-badge-node";

const nodes: Array<Klass<LexicalNode>> = [
  HorizontalRuleNode,
  CodeBlockNode,
  CodeHighlightNode,
  CollapsibleNode,
  MessageBadgeNode,
  ImageNode,
];

export default nodes;

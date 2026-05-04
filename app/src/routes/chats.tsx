import { createFileRoute } from "@tanstack/react-router";
import { ChatHistoryPage } from "@/components/history/chat-history-page";

export const Route = createFileRoute("/chats")({
  component: ChatHistoryPage,
});

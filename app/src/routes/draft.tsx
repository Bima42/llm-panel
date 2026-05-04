import { createFileRoute } from "@tanstack/react-router";
import { DraftPage } from "@/components/chat/draft-page";

export const Route = createFileRoute("/draft")({
  component: DraftPage,
});

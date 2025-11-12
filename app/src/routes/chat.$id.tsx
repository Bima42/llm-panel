import { createFileRoute, useParams } from '@tanstack/react-router';
import ChatPage from '@/components/chat/chat-page';

function ChatRouteComponent() {
  const { id } = useParams({ from: '/chat/$id' });
  return <ChatPage chatId={id} />;
}

export const Route = createFileRoute('/chat/$id')({
    component: ChatRouteComponent
});
import { createFileRoute, useParams } from '@tanstack/react-router';
import App from '@/App';

function ChatRouteComponent() {
  const { id } = useParams({ from: '/chat/$id' });
  return <App chatId={id} />;
}

export const Route = createFileRoute('/chat/$id')({
    component: ChatRouteComponent
});
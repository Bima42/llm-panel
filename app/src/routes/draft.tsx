import { createFileRoute } from '@tanstack/react-router';

// Rendering is handled by TabPanelStack in __root__; this route exists only for URL purposes
export const Route = createFileRoute('/draft')({
    component: () => null,
});

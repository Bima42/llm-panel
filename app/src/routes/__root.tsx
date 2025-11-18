import { createRootRoute, Outlet } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useChatStore } from '@/providers/store-provider';

function RootComponent() {
    const { fetchModels } = useChatStore((state) => state);

    useEffect(() => {
        fetchModels();
    }, [fetchModels]);

    return (
        <main className="bg-surface-warm overflow-hidden">
            <Outlet />
        </main>
    );
}

export const Route = createRootRoute({
    component: RootComponent,
});
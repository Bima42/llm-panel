import { createRootRoute, Outlet } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useChatStore } from '@/providers/store-provider';
import { WindowTitleBar } from '@/components/layout/title-bar';
import { Toaster } from '@/components/ui/sonner';

function RootComponent() {
    const { fetchModels } = useChatStore((state) => state);

    useEffect(() => {
        fetchModels();
    }, [fetchModels]);

    return (
        <main className="bg-surface-warm h-screen w-screen flex flex-col overflow-hidden">
            <WindowTitleBar />
            <Toaster />

            <div className="flex-1 overflow-hidden relative">
                <Outlet />
            </div>
        </main>
    );
}

export const Route = createRootRoute({
    component: RootComponent
});

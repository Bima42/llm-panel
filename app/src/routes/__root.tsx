import { createRootRoute, Outlet } from '@tanstack/react-router';

export const Route = createRootRoute({
    component: () => (
        <main className="bg-surface-warm overflow-hidden">
            <Outlet />
        </main>
    )
});

import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';

export function useMenuNavigation() {
    const navigate = useNavigate();

    useEffect(() => {
        return window.electronAPI.menu.onNavigate((path) => {
            navigate({ to: path as any });
        });
    }, [navigate]);
}

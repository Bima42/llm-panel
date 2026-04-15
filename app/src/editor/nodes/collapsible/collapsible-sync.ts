import { useEffect } from 'react';

export function useDeferredSync(
    contentEditableRef: React.RefObject<HTMLElement | null>,
    pendingSyncRef: React.RefObject<ReturnType<typeof setTimeout> | null>,
    onSync: () => void
): void {
    useEffect(() => {
        const el = contentEditableRef.current;
        if (!el) return;

        const handleBlur = (e: FocusEvent) => {
            const related = e.relatedTarget as Node | null;
            if (related && el.contains(related)) return;

            pendingSyncRef.current = setTimeout(() => {
                pendingSyncRef.current = null;
                onSync();
            }, 50);
        };

        el.addEventListener('blur', handleBlur as EventListener);
        return () => el.removeEventListener('blur', handleBlur as EventListener);
    }, [contentEditableRef, pendingSyncRef, onSync]);
}

export function useCleanupPendingSync(
    pendingSyncRef: React.RefObject<ReturnType<typeof setTimeout> | null>
): void {
    useEffect(() => {
        return () => {
            if (pendingSyncRef.current) {
                clearTimeout(pendingSyncRef.current);
                pendingSyncRef.current = null;
            }
        };
    }, [pendingSyncRef]);
}
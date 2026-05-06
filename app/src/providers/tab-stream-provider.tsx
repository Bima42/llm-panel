import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { tabStore } from '@/stores/tab-store';

interface TabStreamContextType {
    tabId: string;
    currentStreamId: string | null;
    setCurrentStreamId: (id: string | null) => void;
}

const TabStreamContext = createContext<TabStreamContextType | null>(null);

export function TabStreamProvider({ tabId, children }: { tabId: string; children: ReactNode }) {
    const [currentStreamId, setCurrentStreamIdState] = useState<string | null>(null);

    const setCurrentStreamId = useCallback(
        (id: string | null) => {
            setCurrentStreamIdState(id);
            // Mirror into tab-store so closeTab can cancel this tab's stream
            tabStore.getState().setTabStreamId(tabId, id);
        },
        [tabId],
    );

    // Clean up on unmount
    useEffect(() => {
        return () => {
            tabStore.getState().setTabStreamId(tabId, null);
        };
    }, [tabId]);

    return (
        <TabStreamContext.Provider value={{ tabId, currentStreamId, setCurrentStreamId }}>
            {children}
        </TabStreamContext.Provider>
    );
}

export function useTabStream() {
    const ctx = useContext(TabStreamContext);
    if (!ctx) {
        throw new Error('useTabStream must be used within a TabStreamProvider');
    }
    return ctx;
}

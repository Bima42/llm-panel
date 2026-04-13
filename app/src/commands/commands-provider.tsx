import { createContext, useContext, ReactNode, useCallback } from 'react';
import { LexicalEditor } from 'lexical';
import { CommandContext } from './types';

interface CommandsContextType {
    createContext: (
        editor: LexicalEditor,
        worktree: string | undefined,
        fileExclusions: string[],
        anchorRect: DOMRect | null
    ) => CommandContext;
}

const CommandsContext = createContext<CommandsContextType | null>(null);

export function CommandsProvider({ children }: { children: ReactNode }) {
    const createCtx = useCallback(
        (
            editor: LexicalEditor,
            worktree: string | undefined,
            fileExclusions: string[],
            anchorRect: DOMRect | null
        ): CommandContext => ({
            editor,
            worktree,
            fileExclusions,
            anchorRect,
        }),
        []
    );

    return (
        <CommandsContext.Provider value={{ createContext: createCtx }}>
            {children}
        </CommandsContext.Provider>
    );
}

export function useCommands(): CommandsContextType {
    const context = useContext(CommandsContext);
    if (!context) {
        throw new Error('useCommands must be used within CommandsProvider');
    }
    return context;
}
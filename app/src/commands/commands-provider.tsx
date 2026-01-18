import { createContext, useContext, ReactNode, useState, useCallback } from 'react';
import { LexicalEditor } from 'lexical';
import { CommandManifest } from '@/types/TCommand';
import { FileTreeItem } from '@/types/TFileTree';
import { CommandContext } from './types';

interface CommandsContextType {
    // File Picker State
    showFilePicker: boolean;
    fileTree: FileTreeItem[];
    fileWorktree: string | undefined;
    
    // Custom Command Modal State
    showCustomCommandModal: boolean;
    selectedManifest: CommandManifest | null;
    
    // Helpers
    openFilePicker: (data: { tree: FileTreeItem[]; worktree: string }) => void;
    closeFilePicker: () => void;
    openCustomCommand: (manifest: CommandManifest) => void;
    closeCustomCommand: () => void;
    
    // Factory (✅ Modified signature)
    createContext: (
        editor: LexicalEditor,
        worktree: string | undefined,
        fileExclusions: string[]
    ) => CommandContext;
}

const CommandsContext = createContext<CommandsContextType | null>(null);

export function CommandsProvider({ children }: { children: ReactNode }) {
    // File Picker State
    const [showFilePicker, setShowFilePicker] = useState(false);
    const [fileTree, setFileTree] = useState<FileTreeItem[]>([]);
    const [fileWorktree, setFileWorktree] = useState<string | undefined>(undefined);
    
    // Custom Command Modal State
    const [showCustomCommandModal, setShowCustomCommandModal] = useState(false);
    const [selectedManifest, setSelectedManifest] = useState<CommandManifest | null>(null);
    
    // Helpers
    const openFilePicker = useCallback((data: { tree: FileTreeItem[]; worktree: string }) => {
        setFileTree(data.tree);
        setFileWorktree(data.worktree);
        setShowFilePicker(true);
    }, []);
    
    const closeFilePicker = useCallback(() => {
        setShowFilePicker(false);
        setFileTree([]);
        setFileWorktree(undefined);
    }, []);
    
    const openCustomCommand = useCallback((manifest: CommandManifest) => {
        setSelectedManifest(manifest);
        setShowCustomCommandModal(true);
    }, []);
    
    const closeCustomCommand = useCallback(() => {
        setShowCustomCommandModal(false);
        setSelectedManifest(null);
    }, []);
    
    // ✅ Factory: Modified to accept worktree and fileExclusions
    const createContext = useCallback((
        editor: LexicalEditor,
        worktree: string | undefined,
        fileExclusions: string[]
    ): CommandContext => {
        return {
            editor,
            commands: {
                openFilePicker,
                closeFilePicker,
                openCustomCommand,
                closeCustomCommand
            },
            worktree,
            fileExclusions
        };
    }, [openFilePicker, closeFilePicker, openCustomCommand, closeCustomCommand]);
    
    return (
        <CommandsContext.Provider
            value={{
                showFilePicker,
                fileTree,
                fileWorktree,
                showCustomCommandModal,
                selectedManifest,
                openFilePicker,
                closeFilePicker,
                openCustomCommand,
                closeCustomCommand,
                createContext
            }}
        >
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
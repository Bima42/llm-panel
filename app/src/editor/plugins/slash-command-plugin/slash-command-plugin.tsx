import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
    LexicalTypeaheadMenuPlugin,
    useBasicTypeaheadTriggerMatch
} from '@lexical/react/LexicalTypeaheadMenuPlugin';
import { TextNode } from 'lexical';
import { useCallback, useEffect, useMemo, useState } from 'react';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { cn } from '@/lib/utils';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';
import { FilePickerModal, FileTreeItem } from '@/editor/plugins/slash-command-plugin/options/file-option';
import { RegisteredCommand } from '@/types/TCommand';
import { CommandExecutionModal } from '@/editor/plugins/slash-command-plugin/components/command-execution-modal';
import { toast } from 'sonner';
import { handleFileCommand } from './handlers/file-handler';
import { handleTreeCommand } from './handlers/tree-handler';
import { ComponentPickerOption } from '@/editor/plugins/slash-command-plugin/options/base';

/**
 * Plugin to provide a slash command menu with dynamic registry support.
 * 
 * Features:
 * - Loads commands from backend registry (Core + Custom)
 * - Generates menu options dynamically
 * - Routes execution to appropriate handlers
 * - Supports custom commands with generic execution modal
 */
export default function SlashCommandPlugin(): React.JSX.Element {
    const { chat, worktree } = useChatEditor();
    const [editor] = useLexicalComposerContext();
    const [queryString, setQueryString] = useState<string | null>(null);

    // Registry state
    const [registry, setRegistry] = useState<RegisteredCommand[]>([]);

    // File picker state (for /file command)
    const [showFilePicker, setShowFilePicker] = useState(false);
    const [fileTree, setFileTree] = useState<FileTreeItem[]>([]);
    const [fileCommandIcon, setFileCommandIcon] = useState<string>('File');  // Icon for /file command

    // Command execution modal state (for custom commands)
    const [showCommandModal, setShowCommandModal] = useState(false);
    const [selectedCommand, setSelectedCommand] = useState<RegisteredCommand | null>(null);

    // Load the registry on mount
    useEffect(() => {
        window.electronAPI.commands.getRegistry()
            .then((commands) => {
                setRegistry(commands);
                console.log(`✅ [SlashCommandPlugin] Loaded ${commands.length} commands`);
            })
            .catch((error) => {
                console.error('❌ Failed to load commands registry:', error);
                toast.error('Failed to load slash commands. Please restart the app.');
            });
    }, []);

    const checkForTriggerMatch = useBasicTypeaheadTriggerMatch('/', { minLength: 0 });

    // Generate options dynamically from registry
    const options = useMemo(() => {
        const opts = registry.map(
            (cmd) =>
                new ComponentPickerOption(cmd.name, {
                    keywords: [cmd.name, cmd.description],
                    desc: cmd.description,
                    onSelect: () => {} // Handled in onSelectOption
                })
        );

        if (!queryString) return opts;

        const regex = new RegExp(queryString, 'i');
        return opts.filter(
            (option) => regex.test(option.title) || option.keywords.some((keyword: string) => regex.test(keyword))
        );
    }, [registry, queryString]);

    const onSelectOption = useCallback(
        (
            selectedOption: ComponentPickerOption,
            nodeToRemove: TextNode | null,
            closeMenu: () => void,
            matchingString: string
        ) => {
            const command = registry.find((c) => c.name === selectedOption.title);
            if (!command) {
                console.error(`Command not found in registry: ${selectedOption.title}`);
                closeMenu();
                return;
            }

            nodeToRemove?.remove();

            // Route based on command type
            if (command.type === 'core') {
                // Base context for all Core Commands
                const baseContext = {
                    editor,
                    worktree,
                    fileExclusions: chat.fileExclusions,
                    icon: command.icon
                };

                // Mapping of Core Command handlers
                const coreHandlers: Record<string, () => Promise<void>> = {
                    'file': () => {
                        setFileCommandIcon(command.icon);
                        return handleFileCommand({
                            ...baseContext,
                            setFileTree,
                            setShowFilePicker
                        });
                    },
                    'tree': () => handleTreeCommand(baseContext)
                };

                const handler = coreHandlers[command.name];
                
                if (handler) {
                    handler().catch((error) => {
                        console.error(`Failed to execute /${command.name}:`, error);
                        toast.error(`Command failed: ${error.message}`);
                    });
                } else {
                    console.warn(`No handler found for core command: ${command.name}`);
                    toast.error(`Command "${command.name}" is not implemented yet`);
                }
            } else {
                // Custom Commands: open execution modal
                setSelectedCommand(command);
                setShowCommandModal(true);
            }

            closeMenu();
        },
        [registry, worktree, chat.fileExclusions, editor, setFileTree, setShowFilePicker]
    );

    return (
        <>
            <LexicalTypeaheadMenuPlugin<ComponentPickerOption>
                onQueryChange={setQueryString}
                onSelectOption={onSelectOption}
                triggerFn={checkForTriggerMatch}
                options={options}
                menuRenderFn={(anchorElementRef, { selectedIndex, selectOptionAndCleanUp, setHighlightedIndex }) =>
                    anchorElementRef.current && options.length
                        ? ReactDOM.createPortal(
                              <div
                                  role="listbox"
                                  className={cn(
                                      'z-[100] w-[480px] max-h-[320px] overflow-y-auto p-1',
                                      'bg-neutral-50 rounded-sm font-mono text-neutral-700'
                                  )}
                              >
                                  {options.map((option, i: number) => {
                                      const isSelected = selectedIndex === i;

                                      return (
                                          <div
                                              key={option.key}
                                              ref={option.ref as React.Ref<HTMLDivElement>}
                                              role="option"
                                              aria-selected={isSelected}
                                              className={cn(
                                                  'flex items-center justify-between gap-4 px-1 rounded-sm',
                                                  'cursor-pointer transition-colors',
                                                  'text-foreground',
                                                  !isSelected && 'hover:bg-accent dark:hover:bg-neutral-800',
                                                  isSelected && 'bg-blue-600/80 text-white hover:bg-blue-600'
                                              )}
                                              onClick={() => {
                                                  setHighlightedIndex(i);
                                                  selectOptionAndCleanUp(option);
                                              }}
                                              onMouseEnter={() => setHighlightedIndex(i)}
                                          >
                                              <span
                                                  className={cn(
                                                      'font-medium text-sm whitespace-nowrap text-foreground'
                                                  )}
                                              >
                                                  {option.title.toLowerCase()}
                                              </span>
                                              {option.desc && (
                                                  <span
                                                      className={cn(
                                                          'text-xs truncate text-right ml-auto',
                                                          isSelected
                                                              ? 'text-blue-100'
                                                              : 'text-muted-foreground dark:text-neutral-400'
                                                      )}
                                                  >
                                                      {option.desc.toLowerCase()}
                                                  </span>
                                              )}
                                          </div>
                                      );
                                  })}
                              </div>,
                              anchorElementRef.current
                          )
                        : null
                }
            />

            {/* File Picker Modal (for /file command) */}
            {showFilePicker && (
                <FilePickerModal 
                    editor={editor} 
                    fileTree={fileTree} 
                    icon={fileCommandIcon}
                    onClose={() => setShowFilePicker(false)} 
                />
            )}

            {/* Command Execution Modal (for custom commands) */}
            {showCommandModal && selectedCommand && (
                <CommandExecutionModal
                    editor={editor}
                    command={selectedCommand}
                    onClose={() => {
                        setShowCommandModal(false);
                        setSelectedCommand(null);
                    }}
                />
            )}
        </>
    );
}
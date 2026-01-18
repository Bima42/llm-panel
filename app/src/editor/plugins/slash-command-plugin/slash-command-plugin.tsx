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
import { loadCommandsRegistry } from '@/commands/commands-registry';
import { Command } from '@/commands/types';
import { useCommands } from '@/commands/commands-provider';
import { useChatEditor } from '@/editor/providers/chat-editor-provider';
import { ComponentPickerOption } from './base';

export default function SlashCommandPlugin(): React.JSX.Element {
    const [editor] = useLexicalComposerContext();
    const [queryString, setQueryString] = useState<string | null>(null);
    
    // Get worktree and fileExclusions from chat context
    const { chat } = useChatEditor();
    const worktree = chat.worktree;
    const fileExclusions = chat.fileExclusions || [];
    
    // Consume the CommandsProvider
    const commands = useCommands();
    
    // Registry state
    const [registry, setRegistry] = useState<Command[]>([]);
    
    // Load the registry on mount
    useEffect(() => {
        loadCommandsRegistry()
            .then((loadedCommands) => {
                setRegistry(loadedCommands);
                console.log(`✅ [SlashCommandPlugin] Loaded ${loadedCommands.length} commands`);
            })
            .catch((error: unknown) => {
                console.error('❌ Failed to load commands registry:', error);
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
                    onSelect: () => {}
                })
        );
        
        if (!queryString) return opts;
        
        const regex = new RegExp(queryString, 'i');
        return opts.filter(
            (option) => regex.test(option.title) || option.keywords.some((keyword: string) => regex.test(keyword))
        );
    }, [registry, queryString]);
    
    // Execute command when selected
    const onSelectOption = useCallback(
        (
            selectedOption: ComponentPickerOption,
            nodeToRemove: TextNode | null,
            closeMenu: () => void
        ) => {
            const command = registry.find((c) => c.name === selectedOption.title);
            if (!command) {
                console.error(`Command not found in registry: ${selectedOption.title}`);
                closeMenu();
                return;
            }
            
            nodeToRemove?.remove();
            closeMenu();
            
            // Create context with worktree and fileExclusions
            const context = commands.createContext(editor, worktree, fileExclusions);
            
            Promise.resolve(command.execute(context)).catch((error: unknown) => {
                console.error(`Failed to execute /${command.name}:`, error);
            });
        },
        [registry, editor, commands, worktree, fileExclusions]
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
            
            {/* Auto-render all UIComponents */}
            {registry.map((cmd) => {
                const UIComponent = cmd.UIComponent;
                return UIComponent ? <UIComponent key={cmd.name} /> : null;
            })}
        </>
    );
}
En premier, j'ai cet erreurs.
```
Parameter 'line' implicitly has an 'any' type.ts(7006)
⌘+click to open in new tab
(parameter) line: any
```

Ici.
```
            // Add content lines
            const lines = file.content.split('\n');
            lines.forEach((line) => {
                const p = $createParagraphNode();
                p.append($createTextNode(line));
                fileNode.append(p);
            });
```


Puis celle-là.
```
Parameter 'error' implicitly has an 'any' type.ts(7006)
⌘+click to open in new tab
(parameter) error: any
```

ici.
```
    // Execute command when selected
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
            closeMenu();
            
            // ✅ Create context with worktree and fileExclusions
            const context = commands.createContext(editor, worktree, fileExclusions);
            
            // Execute the command
            command.execute(context).catch((error) => {
                console.error(`Failed to execute /${command.name}:`, error);
            });
        },
        [registry, editor, commands, worktree, fileExclusions]  // ✅ Added dependencies
    );
```
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { BrowserWindow, dialog, nativeTheme } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import { DirectoryResult } from '../types';
import { FileContent, FileTreeItem } from '@/editor/plugins/slash-command-plugin/options/file-option';

const execAsync = promisify(exec);

// Declarations for Vite-injected variables
declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;

export interface SystemEvents {
    onSystemThemeChange: (callback: (isDark: boolean) => void) => () => void;
}

/**
 * Creates or restores the main application window.
 */
export async function createMainWindow(): Promise<BrowserWindow> {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.focus();
        return mainWindow;
    }

    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        titleBarStyle: 'hidden',
        titleBarOverlay: {
            color: '#00000000',
            symbolColor: '#ffffff',
            height: 30
        },
        // ---------------------------------
        webPreferences: {
            preload: path.join(__dirname, 'preload.js')
        }
    });

    // Theme handling
    nativeTheme.on('updated', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('sys:theme:updated', nativeTheme.shouldUseDarkColors);
        }
    });

    // Load content
    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
        mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    } else {
        mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
    }

    // DevTools
    mainWindow.webContents.openDevTools();

    return mainWindow;
}

/**
 * Opens a directory selection dialog and returns the file list.
 */
export async function openDirectory(): Promise<DirectoryResult> {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ['openDirectory']
    });

    if (!canceled && filePaths.length > 0) {
        try {
            const files = await fs.readdir(filePaths[0]);
            return { path: filePaths[0], files };
        } catch (error) {
            return {
                path: '',
                files: [],
                error: error instanceof Error ? error.message : 'Unknown error'
            };
        }
    }
    return { path: '', files: [] };
}

/**
 * Returns the current system theme state.
 */
export async function getInitialSystemTheme(): Promise<boolean> {
    return nativeTheme.shouldUseDarkColors;
}

/**
 * Reads the content of a specific file and returns metadata.
 * @param filePath - The absolute path to the file.
 */
export async function readFileContent(filePath: string): Promise<FileContent> {
    try {
        const content = await fs.readFile(filePath, 'utf-8');

        const name = path.basename(filePath);

        let extension = path.extname(filePath);
        if (extension.startsWith('.')) {
            extension = extension.slice(1);
        }

        return {
            path: filePath,
            name,
            extension,
            content
        };
    } catch (error) {
        console.error(`Error reading file at ${filePath}:`, error);
        throw error;
    }
}

/**
 * Recursively reads a directory and returns a tree structure.
 * @param folderPath - The absolute path to the directory to read.
 * @param fileExclusions - An array of file or folder names to exclude.
 */
export async function readFileTree(folderPath: string, fileExclusions: string[] = []): Promise<FileTreeItem[]> {
    try {
        const dirents = await fs.readdir(folderPath, { withFileTypes: true });

        const filteredDirents = dirents.filter((dirent) => {
            const name = dirent.name;
            const isDirectory = dirent.isDirectory();

            for (const exclusion of fileExclusions) {
                // 1. Folder exclusion with trailing slash (e.g., "node_modules/", ".git/")
                if (exclusion.endsWith('/')) {
                    const folderName = exclusion.slice(0, -1);
                    if (isDirectory && name === folderName) {
                        return false;
                    }
                }
                // 2. Glob extension pattern (e.g., "*.log", "*.sql")
                else if (exclusion.startsWith('*.')) {
                    const ext = exclusion.slice(1); // ".log"
                    if (name.endsWith(ext)) {
                        return false;
                    }
                }
                // 3. Exact match (e.g., ".gitignore", "Thumbs.db")
                else if (name === exclusion) {
                    return false;
                }
            }

            return true;
        });

        const items: FileTreeItem[] = await Promise.all(
            filteredDirents.map(async (dirent) => {
                const fullPath = path.join(folderPath, dirent.name);
                const isDirectory = dirent.isDirectory();

                const item: FileTreeItem = {
                    name: dirent.name,
                    path: fullPath,
                    type: isDirectory ? 'folder' : 'file',
                    displayPath: fullPath
                };

                if (isDirectory) {
                    item.children = await readFileTree(fullPath, fileExclusions);
                }

                return item;
            })
        );

        return items.sort((a, b) => {
            if (a.type === b.type) return a.name.localeCompare(b.name);
            return a.type === 'folder' ? -1 : 1;
        });
    } catch (error) {
        console.error(`Error reading directory tree at ${folderPath}:`, error);
        return [];
    }
}

/**
 * Executes the `tree` command and returns raw output.
 * @param folderPath - The absolute path to the directory.
 * @param fileExclusions - Patterns to exclude (e.g., ['node_modules', '*.log', '.git']).
 */
export async function readTree(folderPath: string, fileExclusions: string[] = []): Promise<string> {
    const args: string[] = [];

    if (fileExclusions.length > 0) {
        const pattern = fileExclusions.join('|');
        args.push('-I', `'${pattern}'`);
    }

    const command = ['tree', ...args].join(' ');
    const { stdout } = await execAsync(command, { cwd: folderPath });

    return stdout;
}

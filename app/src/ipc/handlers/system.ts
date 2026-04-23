import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { BrowserWindow, dialog, nativeTheme } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import { DirectoryResult } from '../types';
import { FileContent, FileTreeItem } from '@/types/TFileTree';

const execAsync = promisify(exec);

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;

export interface SystemEvents {
    onSystemThemeChange: (callback: (isDark: boolean) => void) => () => void;
}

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
        webPreferences: {
            preload: path.join(__dirname, 'preload.js')
        }
    });

    nativeTheme.on('updated', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('sys:theme:updated', nativeTheme.shouldUseDarkColors);
        }
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
        mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    } else {
        mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
    }

    mainWindow.webContents.openDevTools();

    return mainWindow;
}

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

export async function getInitialSystemTheme(): Promise<boolean> {
    return nativeTheme.shouldUseDarkColors;
}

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

export async function readFileTree(folderPath: string, fileExclusions: string[] = []): Promise<FileTreeItem[]> {
    try {
        const dirents = await fs.readdir(folderPath, { withFileTypes: true });

        const filteredDirents = dirents.filter((dirent) => {
            const name = dirent.name;
            const isDirectory = dirent.isDirectory();

            for (const exclusion of fileExclusions) {
                if (exclusion.endsWith('/')) {
                    const folderName = exclusion.slice(0, -1);
                    if (isDirectory && name === folderName) {
                        return false;
                    }
                }
                else if (exclusion.startsWith('*.')) {
                    const ext = exclusion.slice(1);
                    if (name.endsWith(ext)) {
                        return false;
                    }
                }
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
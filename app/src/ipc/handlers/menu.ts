import { app, BrowserWindow, Menu, MenuItemConstructorOptions } from 'electron';
import { createMainWindow } from './system';

const isMac = process.platform === 'darwin';

export function setupApplicationMenu(): void {
    const navigate = (path: string) =>
        BrowserWindow.getFocusedWindow()?.webContents.send('menu:navigate', path);

    const template: MenuItemConstructorOptions[] = [
        ...(isMac ? [{
            label: app.name,
            submenu: [
                { role: 'about' as const },
                { type: 'separator' as const },
                {
                    label: 'Settings...',
                    accelerator: 'Cmd+,',
                    click: () => navigate('/settings'),
                },
                { type: 'separator' as const },
                { role: 'services' as const },
                { type: 'separator' as const },
                { role: 'hide' as const },
                { role: 'hideOthers' as const },
                { role: 'unhide' as const },
                { type: 'separator' as const },
                { role: 'quit' as const },
            ],
        }] : []),

        {
            label: 'File',
            submenu: [
                {
                    label: 'New Window',
                    accelerator: 'CmdOrCtrl+Shift+N',
                    click: () => createMainWindow(),
                },
                { type: 'separator' as const },
                {
                    label: 'New Tab',
                    accelerator: 'CmdOrCtrl+T',
                    enabled: false,
                },
                {
                    label: 'New Chat',
                    accelerator: 'CmdOrCtrl+N',
                    click: () => navigate('/draft'),
                },
                { type: 'separator' as const },
                isMac ? { role: 'close' as const } : { role: 'quit' as const },
            ],
        },

        {
            label: 'Edit',
            submenu: [
                { role: 'undo' as const },
                { role: 'redo' as const },
                { type: 'separator' as const },
                { role: 'cut' as const },
                { role: 'copy' as const },
                { role: 'paste' as const },
                { role: 'selectAll' as const },
            ],
        },

        {
            label: 'View',
            submenu: [
                { role: 'reload' as const },
                { role: 'forceReload' as const },
                { role: 'toggleDevTools' as const },
                { type: 'separator' as const },
                { role: 'resetZoom' as const },
                { role: 'zoomIn' as const },
                { role: 'zoomOut' as const },
                { type: 'separator' as const },
                { role: 'togglefullscreen' as const },
            ],
        },

        {
            label: 'Go',
            submenu: [
                {
                    label: 'New Chat',
                    accelerator: 'CmdOrCtrl+N',
                    click: () => navigate('/draft'),
                },
                {
                    label: 'Chat History',
                    accelerator: 'CmdOrCtrl+Shift+H',
                    click: () => navigate('/chats'),
                },
                { type: 'separator' as const },
                {
                    label: 'Settings',
                    click: () => navigate('/settings'),
                },
            ],
        },

        ...(isMac ? [{
            label: 'Window',
            submenu: [
                { role: 'minimize' as const },
                { role: 'zoom' as const },
                { type: 'separator' as const },
                { role: 'front' as const },
            ],
        }] : []),

        {
            role: 'help' as const,
            submenu: [],
        },
    ];

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

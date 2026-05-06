import { ipcMain } from "electron";
import * as agent from "./handlers/agent";
import * as commandExecutor from "./handlers/command-executor";
import * as commandsRegistry from "./handlers/commands-registry";
import * as db from "./handlers/database";
import * as images from "./handlers/images";
import { resolveMessages } from "./handlers/messages/message-resolver";
import * as system from "./handlers/system";
import { readFileContent, readFileTree, readTree } from "./handlers/system";

const AGENT_CHANNELS = {
  CHUNK: "agent:stream:chunk",
  ERROR: "agent:stream:error",
  END: "agent:stream:end",
};

export function registerIPC(): void {
  ipcMain.handle("sys:openDirectory", () => system.openDirectory());
  ipcMain.handle("sys:theme:get", () => system.getInitialSystemTheme());
  ipcMain.handle("file:read", (_, filePath) => readFileContent(filePath));
  ipcMain.handle("file:readFileTree", (_, folderPath, fileExclusions) =>
    readFileTree(folderPath, fileExclusions),
  );
  ipcMain.handle("file:readTree", (_, folderPath, fileExclusions) =>
    readTree(folderPath, fileExclusions),
  );

  ipcMain.handle("db:getSettings", () => db.getSettings());
  ipcMain.handle("db:updateSettings", (_, s) => db.updateSettings(s));

  ipcMain.handle("db:getAllChats", () => db.getAllChats());
  ipcMain.handle("db:getChatById", (_, id) => db.getChatById(id));
  ipcMain.handle("db:createChat", (_, input) => db.createChat(input));
  ipcMain.handle("db:updateChat", (_, id, up) => db.updateChat(id, up));
  ipcMain.handle("db:deleteChat", (_, id) => db.deleteChat(id));

  ipcMain.handle("db:tabs:save", (_, data) => db.saveTabs(data));
  ipcMain.handle("db:tabs:load", () => db.loadTabs());

    ipcMain.handle('agent:stream', async (event, streamId: string, msgs, model) => {
        try {
            const resolvedMessages = await resolveMessages(msgs);
            const generator = agent.stream(streamId, resolvedMessages, model);
            for await (const chunk of generator) {
                event.sender.send(AGENT_CHANNELS.CHUNK, { streamId, chunk });
            }
            event.sender.send(AGENT_CHANNELS.END, { streamId });
        } catch (error: any) {
            console.error('Agent stream error:', error);
            const errorMessage = error.message || 'An unknown error occurred in the agent.';
            event.sender.send(AGENT_CHANNELS.ERROR, { streamId, error: errorMessage });
        }
    });
    ipcMain.handle('agent:cancel', (_, streamId: string) => agent.cancel(streamId));
    ipcMain.handle('agent:validateApiKey', (_, key) => agent.validateApiKey(key));
    ipcMain.handle('agent:getModels', () => agent.getModels());

  ipcMain.handle("commands:getRegistry", () => commandsRegistry.getRegistry());
  ipcMain.handle("commands:execute", (_, executable, args, cwd) =>
    commandExecutor.executeCommand(executable, args, cwd),
  );
  ipcMain.handle(
    "commands:executeCustom",
    (_, commandName: string, executable: string, args: string[]) => {
      const cwd = commandsRegistry.resolveCustomCommandCwd(commandName);
      return commandExecutor.executeCommand(executable, args, cwd);
    },
  );

  ipcMain.handle("images:save", async (_, uuid: string, extension: string, buffer: Uint8Array) => {
    const settings = await db.getSettings();
    return images.saveImage(uuid, extension, buffer, settings.maxImageSizeMB);
  });
  ipcMain.handle("images:read", (_, uuid: string, extension: string) =>
    images.readImage(uuid, extension),
  );
  ipcMain.handle("images:delete", (_, entries: Array<{ id: string; extension: string }>) =>
    images.deleteImages(entries),
  );

  console.log("✅ All IPC handlers registered successfully");
}

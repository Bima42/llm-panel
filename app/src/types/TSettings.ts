import type { CustomModel } from "./TModel";

export interface ConversationConfig {
  id: string;
  name: string;
  description?: string;
  modelId: string;
  skills: string[];
}

export interface Settings {
  appearance: "system" | "light" | "dark";
  globalFileExclusions: string[];
  openRouterApiKey: string | null;
  maxImageSizeMB: number;
  skillsPath: string | null;
  favoriteModelIds: string[];
  customModels: CustomModel[];
  fileCommandIgnoredExtensions: string[];
  configurations: ConversationConfig[];
}

export const DEFAULT_SETTINGS: Settings = {
  appearance: "system",
  globalFileExclusions: [
    "node_modules/",
    ".git/",
    "dist/",
    "build/",
    "*.log",
    ".next/",
    ".cache/",
    "coverage/",
    "*.sql",
  ],
  openRouterApiKey: null,
  maxImageSizeMB: 10,
  skillsPath: null,
  favoriteModelIds: [],
  customModels: [],
  configurations: [],
  fileCommandIgnoredExtensions: [
    "png",
    "jpg",
    "jpeg",
    "gif",
    "svg",
    "ico",
    "webp",
    "bmp",
    "tiff",
    "mp4",
    "mp3",
    "wav",
    "avi",
    "mov",
    "flac",
    "zip",
    "tar",
    "gz",
    "rar",
    "7z",
    "woff",
    "woff2",
    "ttf",
    "eot",
    "otf",
    "sqlite",
    "db",
    "exe",
    "dll",
    "so",
    "dylib",
    "lock",
    "pdf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "psd",
    "ai",
  ],
};

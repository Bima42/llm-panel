export interface Settings {
  appearance: 'system' | 'light' | 'dark';
  globalFileExclusions: string[];
  openRouterApiKey: string | null;
  maxImageSizeMB: number;
  skillsPath: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  appearance: 'system',
  globalFileExclusions: [
      'node_modules/',
      '.git/',
      'dist/',
      'build/',
      '*.log',
      '.next/',
      '.cache/',
      'coverage/',
      '*.sql'
  ],
  openRouterApiKey: null,
  maxImageSizeMB: 10,
  skillsPath: null
};
export interface Settings {
    appearance: 'system' | 'light' | 'dark';
    globalFileExclusions: string[];
  }
  
  // Settings par défaut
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
      '*.sql',
    ],
  };
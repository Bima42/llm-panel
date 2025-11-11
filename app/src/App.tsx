import React, { useState } from 'react';

// Interface for the directory result from Electron API
interface DirectoryResult {
  path: string;
  files: string[];
  error?: string;
}

const App: React.FC = () => {
  const [dirPath, setDirPath] = useState<string>('');
  const [files, setFiles] = useState<string[]>([]);
  const [showResult, setShowResult] = useState<boolean>(false);

  const handleSelectDirectory = async (): Promise<void> => {
    try {
      // Call the Electron API exposed by the preload script
      const result: DirectoryResult = await window.electronAPI.openDirectory();
      
      if (result.path) {
        // Update state with directory path and files
        setDirPath(result.path);
        setFiles(result.files);
        setShowResult(true);
      }
    } catch (error) {
      console.error('Error selecting directory:', error);
      alert('Une erreur est survenue lors de la sélection du dossier');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-8">
      <div className="bg-white rounded-lg shadow-md p-8 max-w-2xl w-full">
        <h1 className="text-3xl font-bold text-gray-800 mb-6">
          📁 File System Access
        </h1>
        
        <button
          onClick={handleSelectDirectory}
          className="bg-blue-600 text-white px-5 py-2.5 text-base rounded hover:bg-blue-700 active:bg-blue-800 transition-colors duration-200"
        >
          Select a Directory
        </button>
        
        {showResult && (
          <div className="mt-8 pt-8 border-t border-gray-300">
            <h2 className="text-xl font-semibold text-gray-800 mb-2">
              Directory: <span className="text-blue-600 font-mono break-all">{dirPath}</span>
            </h2>
            
            <h3 className="text-lg font-semibold text-gray-800 mt-4 mb-2">
              Contents (<span>{files.length}</span> items):
            </h3>
            
            <ul className="list-none p-0 max-h-96 overflow-y-auto">
              {files.map((file, index) => (
                <li
                  key={index}
                  className="py-2 px-3 border-b border-gray-200 font-mono text-sm hover:bg-gray-50 transition-colors"
                >
                  {file}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
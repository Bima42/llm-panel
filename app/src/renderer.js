import './index.css';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';

function App() {
  const [directoryPath, setDirectoryPath] = useState('');
  const [files, setFiles] = useState([]);

  const handleSelectDirectory = async () => {
    const result = await window.electronAPI.openDirectory();
    setDirectoryPath(result.path);
    setFiles(result.files);
  };

  return (
    <div>
      <h1>📁 File System Access</h1>
      <button onClick={handleSelectDirectory}>
        Select a Directory
      </button>
      
      {directoryPath && (
        <div>
          <h2>Directory: {directoryPath}</h2>
          <h3>Contents ({files.length} items):</h3>
          <ul>
            {files.map((file, index) => (
              <li key={index}>{file}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const container = document.getElementById('root');
const root = createRoot(container);
root.render(<App />);

/**
 * This file will automatically be loaded by webpack and run in the "renderer" context.
 * To learn more about the differences between the "main" and the "renderer" context in
 * Electron, visit:
 *
 * https://electronjs.org/docs/tutorial/process-model
 *
 * By default, Node.js integration in this file is disabled. When enabling Node.js integration
 * in a renderer process, please be aware of potential security implications. You can read
 * more about security risks here:
 *
 * https://electronjs.org/docs/tutorial/security
 *
 * To enable Node.js integration in this file, open up `main.js` and enable the `nodeIntegration`
 * flag:
 *
 * ```
 *  // Create the browser window.
 *  mainWindow = new BrowserWindow({
 *    width: 800,
 *    height: 600,
 *    webPreferences: {
 *      nodeIntegration: true
 *    }
 *  });
 * ```
 */

import './index.css';

console.log(
  '👋 This message is being logged by "renderer.js", included via webpack',
);

// Attendre que le DOM soit chargé
document.addEventListener('DOMContentLoaded', () => {
  const selectDirBtn = document.getElementById('selectDirBtn');
  const resultDiv = document.getElementById('result');
  const dirPathSpan = document.getElementById('dirPath');
  const fileCountSpan = document.getElementById('fileCount');
  const fileList = document.getElementById('fileList');

  // Gestion du clic sur le bouton
  selectDirBtn.addEventListener('click', async () => {
    try {
      // Appel à l'API exposée par le preload script
      const result = await window.electronAPI.openDirectory();
      
      if (result.path) {
        // Afficher le chemin du dossier
        dirPathSpan.textContent = result.path;
        
        // Afficher le nombre de fichiers
        fileCountSpan.textContent = result.files.length;
        
        // Vider la liste actuelle
        fileList.innerHTML = '';
        
        // Ajouter chaque fichier à la liste
        result.files.forEach(file => {
          const li = document.createElement('li');
          li.textContent = file;
          fileList.appendChild(li);
        });
        
        // Afficher la zone de résultat
        resultDiv.style.display = 'block';
      }
    } catch (error) {
      console.error('Error selecting directory:', error);
      alert('Une erreur est survenue lors de la sélection du dossier');
    }
  });
});
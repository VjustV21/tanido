// Lo único que el juego puede pedirle a la ventana: cerrarse.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('escritorio', { salir: () => ipcRenderer.send('salir') });

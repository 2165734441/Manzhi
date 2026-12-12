'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('pin',{info:()=>ipcRenderer.invoke('mz17:pin-info'),update:value=>ipcRenderer.invoke('mz17:pin-update',value),close:()=>ipcRenderer.send('mz17:pin-close'),minimize:()=>ipcRenderer.send('mz17:pin-minimize')});

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const zip=require('./vendor/fflate.cjs');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const stamp=()=>new Date().toISOString().replace(/[:.]/g,'-');
const parseStore=data=>{
 const value=JSON.parse(Buffer.from(data).toString('utf8'));if(!value||!Array.isArray(value.canvases))throw Error('不是有效的漫纸备份');
 for(const c of value.canvases){if(!c||typeof c!=='object'||typeof c.id!=='string'||(c.nodes!==undefined&&!Array.isArray(c.nodes))||(c.links!==undefined&&!Array.isArray(c.links)))throw Error('备份中的画布结构无效');c.nodes??=[];c.links??=[];for(const n of c.nodes)if(!n||typeof n!=='object'||typeof n.id!=='string'||typeof n.type!=='string')throw Error('备份中的节点结构无效')}
 if(value.cards!==undefined&&(!value.cards||typeof value.cards!=='object'||Array.isArray(value.cards)))throw Error('备份中的卡片库结构无效');return value;
};
function inspect(bytes){
 const input=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes,'base64');
 if(input.length>1024*1024*1024)throw Error('备份超过 1GB，请拆分后再恢复');
 if(input[0]!==80||input[1]!==75){const data=parseStore(input);return{data,files:{},legacy:true,count:0}}
 let total=0,entries=0;
 const files=zip.unzipSync(input,{filter:entry=>{
  if(++entries>15000||entry.originalSize>220*1024*1024||(total+=entry.originalSize)>1024*1024*1024)throw Error('备份包含过多或过大的文件');
  if(entry.name.endsWith('/'))return false;
  if(entry.name!=='data.json'&&entry.name!=='manifest.json'&&(!/^assets\/[^/\\\0]+$/.test(entry.name)||['.','..'].includes(entry.name.slice(7))))throw Error('备份包含不允许的路径：'+entry.name);
  return true;
 }});
 if(!files['data.json'])throw Error('备份缺少 data.json');
 const data=parseStore(files['data.json']);
 if(files['manifest.json']){
  const manifest=JSON.parse(Buffer.from(files['manifest.json']).toString('utf8'));
  for(const [name,digest] of Object.entries(manifest.sha256||{}))if(!files[name]||hash(files[name])!==digest)throw Error('文件校验失败：'+name);
 }
 const assets=Object.keys(files).filter(f=>f.startsWith('assets/'));
 return{data,files,legacy:false,count:assets.length};
}
module.exports=function setup(api){
 const {app,ipcMain,dialog,Notification,ensureDir,dataFile,assetsDir,resolveInVault,getWindow,showWin}=api;
 const backupDir=()=>path.join(ensureDir(),'backups');
 function packVault(json){
  const value=typeof json==='string'?json:fs.readFileSync(dataFile(),'utf8');parseStore(Buffer.from(value));
  const files={'data.json':Buffer.from(value)},digests={};
  for(const entry of fs.readdirSync(assetsDir(),{withFileTypes:true})){
   if(!entry.isFile()||entry.isSymbolicLink())continue;
   const key='assets/'+entry.name,absolute=resolveInVault(key);if(!absolute)throw Error('非法附件路径');
   files[key]=fs.readFileSync(absolute);
  }
  for(const [name,data] of Object.entries(files))digests[name]=hash(data);
  files['manifest.json']=Buffer.from(JSON.stringify({format:'manzhi-vault',version:1,created:new Date().toISOString(),sha256:digests}));
  return Buffer.from(zip.zipSync(files,{level:3}));
 }
 function automaticBackup(force=false){
  if(!fs.existsSync(dataFile()))return null;
  const parsed=JSON.parse(fs.readFileSync(dataFile(),'utf8'));
  if(!force&&parsed.settings&&parsed.settings.autoBackup===false)return null;
  const folder=backupDir();fs.mkdirSync(folder,{recursive:true});
  const previous=fs.readdirSync(folder).filter(f=>/^auto-.*\.zip$/.test(f)).sort();
  if(!force&&previous.length&&Date.now()-fs.statSync(path.join(folder,previous.at(-1))).mtimeMs<24*3600000)return null;
  const destination=path.join(folder,(force?'before-restore-':'auto-')+stamp()+'.zip');
  fs.writeFileSync(destination,packVault());
  if(!force)for(const old of previous.slice(0,Math.max(0,previous.length-4)))fs.unlinkSync(path.join(folder,old));
  return destination;
 }
 ipcMain.handle('mz:backup-vault',async(_event,json)=>{
  try{
   const result=await dialog.showSaveDialog(getWindow(),{title:'完整备份（含图片、PDF 与附件）',defaultPath:path.join(app.getPath('downloads'),'漫纸完整备份-'+stamp()+'.zip'),filters:[{name:'漫纸完整备份',extensions:['zip']}]});
   if(result.canceled||!result.filePath)return{ok:false,canceled:true};
   fs.writeFileSync(result.filePath,packVault(json));return{ok:true,path:result.filePath};
  }catch(error){return{ok:false,error:error.message}}
 });
 ipcMain.handle('mz:inspect-backup',(_event,b64)=>{try{const r=inspect(b64);return{ok:true,canvases:r.data.canvases.length,assets:r.count,legacy:r.legacy,notes:r.data.canvases.reduce((a,c)=>a+(c.nodes||[]).length,0)}}catch(e){return{ok:false,error:e.message}}});
 ipcMain.handle('mz:restore-vault',(_event,b64)=>{
  try{
   const r=inspect(b64),previous=automaticBackup(true),mapping=new Map(),token=Date.now().toString(36)+'-'+crypto.randomBytes(3).toString('hex');assetsDir();
   // Restore attachments under fresh names, preserving every existing resource and history.
   for(const [name,bytes] of Object.entries(r.files)){
    if(!name.startsWith('assets/'))continue;
    const rel='assets/restore-'+token+'-'+path.basename(name),absolute=resolveInVault(rel);
    if(!absolute)throw Error('非法资源路径');fs.writeFileSync(absolute,bytes);mapping.set(name,rel);
   }
   function rewrite(value){if(!value||typeof value!=='object')return;for(const key of Object.keys(value)){if(key==='rel'&&mapping.has(value[key]))value[key]=mapping.get(value[key]);else rewrite(value[key])}}
   rewrite(r.data);const temporary=dataFile()+'.restore-tmp';fs.writeFileSync(temporary,JSON.stringify(r.data),'utf8');fs.renameSync(temporary,dataFile());
   return{ok:true,data:r.data,previous,legacy:r.legacy};
  }catch(e){return{ok:false,error:e.message}}
 });
 const noticeFile=path.join(app.getPath('userData'),'task-reminders.json');
 let noticed={};try{noticed=JSON.parse(fs.readFileSync(noticeFile,'utf8'))}catch{}
 function notifyTask(task){
  if(!task||!task.key||typeof task.title!=='string')return{ok:false};
  if(noticed[task.key])return{ok:true,duplicate:true};
  noticed[task.key]=Date.now();const recent=Object.entries(noticed).sort((a,b)=>b[1]-a[1]).slice(0,3000);noticed=Object.fromEntries(recent);
  try{fs.mkdirSync(path.dirname(noticeFile),{recursive:true});fs.writeFileSync(noticeFile,JSON.stringify(noticed))}catch{}
  const w=getWindow();if(w&&!w.isDestroyed())w.webContents.send('mz:task-due',task);
  if(Notification.isSupported()){
   const notification=new Notification({title:'漫纸 · 任务提醒',body:task.title.slice(0,240),silent:false});
   notification.on('click',()=>{showWin();getWindow()?.webContents.send('mz:navigate',{canvasId:task.canvasId,nodeId:task.nodeId})});notification.show();
  }
  return{ok:true};
 }
 ipcMain.handle('mz:notify-task',(_event,task)=>notifyTask(task));
 let lastBackupCheck=0;
 function scan(){
  try{
   if(!fs.existsSync(dataFile()))return;
   const data=JSON.parse(fs.readFileSync(dataFile(),'utf8'));
   if(Date.now()-lastBackupCheck>3600000){automaticBackup();lastBackupCheck=Date.now()}
   const seen=new Set();
   for(const c of data.canvases||[]){if(c.trashed)continue;for(const n of c.nodes||[])for(const item of n.items||[]){
    if(item.d||item.remind===false||!item.due)continue;
    const due=new Date(item.due).getTime();if(!Number.isFinite(due)||due>Date.now())continue;
    const key=(n.cardId||n.id)+':'+(item.id||item.t)+':'+item.due;if(seen.has(key))continue;seen.add(key);
    notifyTask({key,title:item.t||n.title||'待办事项',canvasId:c.id,nodeId:n.id});
   }}
  }catch(error){console.error('漫纸后台检查：',error.message)}
 }
 const timer=setInterval(scan,20000);timer.unref?.();setTimeout(scan,2000).unref?.();
 return{packVault,inspect,automaticBackup,notifyTask,scan};
};
module.exports.inspect=inspect;

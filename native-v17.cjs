'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),readline=require('node:readline');
class WindowService17 {
 constructor(){this.child=null;this.pending=new Map();this.next=0;this.ready=null}
 async start(){
  if(this.ready)return this.ready;
  this.ready=new Promise((resolve,reject)=>{
   const executable=path.join(process.env.SystemRoot||'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe');
   const child=this.child=spawn(executable,['-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'native/window-service.ps1')],{windowsHide:true,stdio:['pipe','pipe','pipe']});
   let stderr='';child.stderr.on('data',data=>stderr=(stderr+data.toString()).slice(-3000));
   const timer=setTimeout(()=>reject(new Error('窗口服务启动超时')),15000);
   readline.createInterface({input:child.stdout}).on('line',line=>{let record;try{record=JSON.parse(line.replace(/^\uFEFF/,''))}catch{return}if(record.ready){clearTimeout(timer);resolve();return}const request=this.pending.get(record.id);if(!request)return;this.pending.delete(record.id);clearTimeout(request.timer);record.ok?request.resolve(record.result):request.reject(new Error(record.error||'窗口操作失败'))});
   const closed=error=>{clearTimeout(timer);this.child=null;this.ready=null;for(const pending of this.pending.values()){clearTimeout(pending.timer);pending.reject(error)}this.pending.clear();reject(error)};
   child.once('error',closed);child.once('exit',code=>closed(new Error('窗口服务已关闭'+(code?': '+stderr:''))));
  });
  try{await this.ready}catch(error){this.child?.stdin.end();this.ready=null;throw error}
 }
 async send(action,data={}){await this.start();const id=++this.next;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{this.pending.delete(id);reject(new Error('窗口操作超时，请刷新后重试'))},10000);this.pending.set(id,{resolve,reject,timer});this.child.stdin.write(JSON.stringify({id,action,...data})+'\n',error=>{if(error){clearTimeout(timer);this.pending.delete(id);reject(error)}})})}
 async stop(){if(!this.child)return;const child=this.child;try{await this.send('stop')}finally{child.stdin.end();await new Promise(resolve=>{if(child.exitCode!==null)return resolve();const timer=setTimeout(resolve,2000);child.once('exit',()=>{clearTimeout(timer);resolve()})});child.unref()}}
}
module.exports=function setup17(api){
 const {app,BrowserWindow,ipcMain,globalShortcut,nativeTheme,getWindow,openBrowserLink}=api;
 const pins=new Map(),service=new WindowService17();let enabled=false,hotkeys=[],shuttingDown=false,allowQuit=false;
 const mainOnly=event=>{if(event.sender!==getWindow()?.webContents)throw new Error('这个操作只能在漫纸主窗口中使用')};
 const state=()=>({ok:true,mainTop:!!getWindow()?.isAlwaysOnTop(),menuVisible:!!getWindow()?.isMenuBarVisible(),pinCount:pins.size,pins:[...pins.values()].map(r=>({id:r.window.id,title:r.payload.title,alwaysOnTop:r.window.isAlwaysOnTop(),preferences:r.preferences,itemCount:r.payload.items.length})),external:{enabled,hotkeys}});
 const prefs=value=>({mode:['solid','content','clear'].includes(value?.mode)?value.mode:'content',alpha:Math.max(0,Math.min(100,Number.isFinite(+value?.alpha)?+value.alpha:78)),zoom:Math.max(.25,Math.min(4,+value?.zoom||1.25)),color:/^#[\da-f]{6}$/i.test(value?.color)?value.color:'#111827',foreground:/^#[\da-f]{6}$/i.test(value?.foreground)?value.foreground:'#E9EDF5'});
 const notify=()=>{const w=getWindow();if(w&&!w.isDestroyed())w.webContents.send('mz17:state',state())};
 const bind=(name,fn)=>ipcMain.handle(name,async(event,...args)=>{try{mainOnly(event);return await fn(...args)}catch(error){return{ok:false,error:String(error?.message||error)}}});
 function payload(value){if(!value||!Array.isArray(value.items)||!value.items.length)throw new Error('请先选中要置顶的文字或图片');return{title:String(value.title||'置顶阅读').slice(0,120),items:value.items.slice(0,24).map(item=>({title:String(item.title||'').slice(0,200),text:String(item.text||'').slice(0,150000),image:typeof item.image==='string'&&/^data:image\/(png|jpeg|webp|gif|bmp);base64,[a-z\d+/=\s]+$/i.test(item.image)&&item.image.length<32*1024*1024?item.image:null}))}}
 bind('mz17:state',()=>state());
 bind('mz17:theme',theme=>{if(!['dark','light'].includes(theme))throw new Error('无效主题');nativeTheme.themeSource=theme;return{ok:true}});
 bind('mz17:main-top',value=>{getWindow().setAlwaysOnTop(!!value);notify();return state()});
 bind('mz17:content-pin',(value,options)=>{
  const content=payload(value),preferences=prefs(options),icon=path.join(__dirname,'build/icon.ico');
  const window=new BrowserWindow({width:620,height:520,minWidth:240,minHeight:140,frame:false,transparent:true,backgroundColor:'#00000000',alwaysOnTop:true,resizable:true,hasShadow:false,autoHideMenuBar:true,title:'漫纸置顶 · '+content.title,icon,webPreferences:{preload:path.join(__dirname,'pin-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false,spellcheck:false}});
  const record={window,payload:content,preferences};pins.set(window.id,record);window.removeMenu();window.webContents.setWindowOpenHandler(({url})=>{openBrowserLink(url);return{action:'deny'}});window.webContents.on('will-navigate',event=>event.preventDefault());window.on('closed',()=>{pins.delete(window.id);notify()});window.loadFile(path.join(__dirname,'app/pin-panel.html'));notify();return{ok:true,id:window.id,preferences};
 });
 const pinRecord=event=>{const record=[...pins.values()].find(r=>r.window.webContents===event.sender);if(!record)throw new Error('浮窗已关闭');return record};
 ipcMain.handle('mz17:pin-info',event=>{try{const r=pinRecord(event);return{ok:true,...r.payload,preferences:r.preferences,alwaysOnTop:r.window.isAlwaysOnTop()}}catch(error){return{ok:false,error:error.message}}});
 ipcMain.handle('mz17:pin-update',(event,value)=>{try{const r=pinRecord(event);r.preferences=prefs({...r.preferences,...value});if(typeof value?.alwaysOnTop==='boolean')r.window.setAlwaysOnTop(value.alwaysOnTop);notify();return{ok:true,preferences:r.preferences,alwaysOnTop:r.window.isAlwaysOnTop()}}catch(error){return{ok:false,error:error.message}}});
 ipcMain.on('mz17:pin-close',event=>{try{pinRecord(event).window.close()}catch{}});
 ipcMain.on('mz17:pin-minimize',event=>{try{pinRecord(event).window.minimize()}catch{}});
 const requireEnabled=()=>{if(!enabled)throw new Error('请先主动开启外部窗口置顶服务')};
 const excludes=()=>[process.pid];
 async function foreground(){requireEnabled();const selected=await service.send('foreground');if(!selected||excludes().includes(selected.pid))return{ok:false,error:'请先切换到要置顶的其他软件窗口'};const result=await service.send('toggle',{handle:selected.handle,pid:selected.pid,exclude:excludes()});notify();getWindow()?.webContents.send('mz17:notice',{text:(result.topmost?'已置顶：':'已取消置顶：')+result.title});return{ok:true,window:result}}
 bind('mz17:external-enable',async options=>{
  if(options?.confirmed!==true)throw new Error('请在服务设置中确认后开启');
  if(enabled)return state();const keys=Array.isArray(options.hotkeys)?[...new Set(options.hotkeys)].filter(Boolean):[];if(keys.length>2||keys.some(k=>typeof k!=='string'||k.length>80||!/^((Ctrl|Control|Alt|Shift)\+)*(F([1-9]|1[0-9]|2[0-4])|[A-Z0-9])$/.test(k)||['Alt+F4','Ctrl+Q','Ctrl+Alt+Delete'].includes(k)))throw new Error('请选择有效的置顶快捷键，可留空后从窗口列表操作');
  try{await service.start();for(const key of keys){if(!globalShortcut.register(key,()=>foreground().catch(error=>getWindow()?.webContents.send('mz17:notice',{text:error.message}))))throw new Error('快捷键 '+key+' 已被其他软件占用');hotkeys.push(key)}enabled=true;notify();return state()}catch(error){for(const key of hotkeys)globalShortcut.unregister(key);hotkeys=[];await service.stop().catch(()=>{});throw error}
 });
 async function disable(){enabled=false;for(const key of hotkeys)globalShortcut.unregister(key);hotkeys=[];await service.stop();notify();return state()}
 bind('mz17:external-disable',disable);
 bind('mz17:external-list',async()=>{requireEnabled();return{ok:true,windows:await service.send('list',{exclude:excludes()})}});
 bind('mz17:external-toggle',async item=>{requireEnabled();if(!item||!/^\d{1,20}$/.test(String(item.handle))||!Number.isInteger(item.pid))throw new Error('请选择有效的窗口');const window=await service.send('toggle',{handle:String(item.handle),pid:item.pid,top:typeof item.top==='boolean'?item.top:undefined,exclude:excludes()});notify();return{ok:true,window}});
 bind('mz17:external-foreground',foreground);
 app.on('before-quit',event=>{if(allowQuit||(!enabled&&!service.child))return;event.preventDefault();if(shuttingDown)return;shuttingDown=true;Promise.race([disable().catch(()=>{}),new Promise(r=>setTimeout(r,5000))]).finally(()=>{allowQuit=true;service.child?.stdin.end();app.quit()})});
 return{state,disable,service};
};

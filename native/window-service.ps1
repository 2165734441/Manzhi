$ErrorActionPreference='Stop'
[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class ManzhiWindows17 {
 public delegate bool EnumProc(IntPtr h, IntPtr l);
 [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc fn, IntPtr l);
 [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
 [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetLong64(IntPtr h,int n);
 [DllImport("user32.dll",EntryPoint="GetWindowLongW")] static extern int GetLong32(IntPtr h,int n);
 [DllImport("user32.dll",SetLastError=true)] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int z,uint flags);
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attr,out int value,int size);
 public class Window { public string handle; public uint pid; public string title; public bool topmost; }
 static bool Top(IntPtr h) {return ((IntPtr.Size==8?GetLong64(h,-20).ToInt64():GetLong32(h,-20))&8)!=0;}
 static Window Info(IntPtr h) {if(h==IntPtr.Zero||!IsWindow(h))return null;uint pid;GetWindowThreadProcessId(h,out pid);var title=new StringBuilder(1024);GetWindowText(h,title,title.Capacity);return new Window{handle=h.ToInt64().ToString(),pid=pid,title=title.ToString(),topmost=Top(h)};}
 public static Window Describe(string h) {return Info(new IntPtr(long.Parse(h)));}
 public static Window Foreground() {return Info(GetForegroundWindow());}
 public static Window[] List() {var found=new List<Window>();EnumWindows((h,l)=>{int cloaked=0;try{DwmGetWindowAttribute(h,14,out cloaked,4);}catch{}if(IsWindowVisible(h)&&!IsIconic(h)&&cloaked==0){var w=Info(h);if(w!=null&&!string.IsNullOrWhiteSpace(w.title))found.Add(w);}return true;},IntPtr.Zero);return found.ToArray();}
 public static bool Set(string handle,uint pid,bool top) {var h=new IntPtr(long.Parse(handle));var w=Info(h);if(w==null||w.pid!=pid)throw new Exception("窗口已经关闭或已改变，请刷新列表");if(!SetWindowPos(h,new IntPtr(top?-1:-2),0,0,0,0,0x13))throw new Exception("无法修改这个窗口的置顶状态（系统错误 "+Marshal.GetLastWin32Error()+"）");return Top(h)==top;}
}
'@
$changes=@{}
function Release-Changes {
 foreach($entry in @($changes.Values)) {try {$current=[ManzhiWindows17]::Describe($entry.handle);if($current -and $current.pid -eq $entry.pid -and $current.topmost -eq $entry.applied){[void][ManzhiWindows17]::Set($entry.handle,$entry.pid,$entry.original)}}catch{}}
 $changes.Clear()
}
function Reply($value) {[Console]::WriteLine(($value|ConvertTo-Json -Depth 8 -Compress))}
Reply @{ready=$true}
try {
 while($null -ne ($line=[Console]::ReadLine())) {
  $command=$null
  try {
   $command=$line|ConvertFrom-Json
   switch($command.action) {
    'list' {$result=@([ManzhiWindows17]::List()|Where-Object { $command.exclude -notcontains $_.pid });break}
    'foreground' {$result=[ManzhiWindows17]::Foreground();break}
    'describe' {$result=[ManzhiWindows17]::Describe([string]$command.handle);break}
    'toggle' {
     $current=[ManzhiWindows17]::Describe([string]$command.handle)
     if(!$current -or $current.pid -ne $command.pid -or $command.exclude -contains $current.pid){throw '请选择当前存在的其他软件窗口'}
     if(!$changes.ContainsKey($current.handle)){$changes[$current.handle]=@{handle=$current.handle;pid=$current.pid;original=$current.topmost;applied=$current.topmost}}
     $desired=if($null -ne $command.top){[bool]$command.top}else{!$current.topmost}
     if(![ManzhiWindows17]::Set($current.handle,$current.pid,$desired)){throw '系统没有应用置顶状态'}
     $changes[$current.handle].applied=$desired
     $result=[ManzhiWindows17]::Describe($current.handle);break
    }
    'release' {Release-Changes;$result=$true;break}
    'stop' {Release-Changes;Reply @{id=$command.id;ok=$true;result=$true};exit}
    default {throw '未知窗口操作'}
   }
   Reply @{id=$command.id;ok=$true;result=$result}
  }catch{Reply @{id=$command.id;ok=$false;error=$_.Exception.Message}}
 }
}finally{Release-Changes}

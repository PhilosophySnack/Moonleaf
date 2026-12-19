using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Windows.Forms;
using System.Windows.Automation;

internal static class Context {
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MonitorInfo { public int Size; public Rect Bounds, Work; public uint Flags; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr handle, out Rect rect);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr handle, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorInfo info);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr handle, out uint pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr handle, System.Text.StringBuilder name, int size);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int mouseButton);
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    static bool Fullscreen(IntPtr handle, int host) {
        uint pid;
        GetWindowThreadProcessId(handle, out pid);
        if(handle == IntPtr.Zero || pid == host || handle == GetShellWindow()) return false;
        var name = new System.Text.StringBuilder(128);
        GetClassName(handle, name, name.Capacity);
        if(name.ToString()=="Progman" || name.ToString()=="WorkerW" || name.ToString()=="Shell_TrayWnd") return false;
        int state;
        if(SHQueryUserNotificationState(out state)==0 && (state==3 || state==4)) return true;
        var monitor = new MonitorInfo(); monitor.Size = Marshal.SizeOf(monitor);
        Rect rect;
        if(!GetWindowRect(handle,out rect) || !GetMonitorInfo(MonitorFromWindow(handle,2),ref monitor)) return false;
        var b=monitor.Bounds;
        return rect.Left<=b.Left && rect.Top<=b.Top && rect.Right>=b.Right && rect.Bottom>=b.Bottom;
    }
    [StructLayout(LayoutKind.Sequential)] struct Device { public ushort Page, Usage; public uint Flags; public IntPtr Target; }
    [DllImport("user32.dll")] static extern bool RegisterRawInputDevices(Device[] devices, uint count, uint size);
    [DllImport("user32.dll")] static extern uint GetRawInputData(IntPtr handle, uint command, IntPtr buffer, ref uint size, uint header);
    [DllImport("user32.dll")] static extern int GetMessageTime();
    static string Focus() {
        try {
            var foreground=GetForegroundWindow();
            var element=AutomationElement.FocusedElement;
            if(foreground==IntPtr.Zero || element==null || foreground!=GetForegroundWindow())return "unknown";
            var flag=element.GetCurrentPropertyValue(AutomationElement.IsPasswordProperty,true);
            return flag is bool ? ((bool)flag ? "secure" : "clear") : "unknown";
        } catch { return "unknown"; }
    }
    sealed class InputWindow : NativeWindow {
        readonly SortedSet<int> caps=new SortedSet<int>();
        readonly Timer timer=new Timer();
        readonly bool privacy,avoid,mirror;
        readonly int host;
        readonly uint header=(uint)(8+2*IntPtr.Size);
        readonly IntPtr packet=Marshal.AllocHGlobal(64);
        string previous=null,focus="unknown";
        bool fullscreen=false,registered=false;
        int buttons=0,tick=0;
        IntPtr previousForeground=IntPtr.Zero;
        public InputWindow(int hostId,string[] args) {
            host=hostId;
            mirror=Array.IndexOf(args,"mirror")>=0;
            privacy=mirror || Array.IndexOf(args,"privacy")>=0;
            avoid=Array.IndexOf(args,"fullscreen")>=0;
            CreateHandle(new CreateParams{Parent=new IntPtr(-3)});
            if(mirror){
                var devices=new[]{new Device{Page=1,Usage=6,Flags=0x100,Target=Handle},new Device{Page=1,Usage=2,Flags=0x100,Target=Handle}};
                registered=RegisterRawInputDevices(devices,(uint)devices.Length,(uint)Marshal.SizeOf(typeof(Device)));
            }
            timer.Interval=16;
            timer.Tick+=delegate { Poll(); };
            Poll();timer.Start();
        }
        void RefreshFocus(){
            var foreground=GetForegroundWindow();
            if(foreground!=previousForeground){caps.Clear();previousForeground=foreground;}
            focus=privacy?Focus():"unknown";
            if(focus!="clear" || fullscreen)caps.Clear();
        }
        void Publish(bool heartbeat){
            string value=focus+" "+(fullscreen?"1":"0")+" "+buttons+" "+(registered?"ready":"off")+" "+String.Join(",",caps);
            if(value!=previous||heartbeat){Console.WriteLine(value);previous=value;}
        }
        void Poll(){
            if(tick%8==0){
                fullscreen=avoid && Fullscreen(GetForegroundWindow(),host);
                RefreshFocus();
            }
            buttons=(GetAsyncKeyState(1)<0?1:0)|(GetAsyncKeyState(2)<0?2:0)|(GetAsyncKeyState(4)<0?4:0);
            Publish(tick++%75==0);
        }
        protected override void WndProc(ref Message m){
            if(m.Msg==0x00ff && registered){
                uint size=header;
                if(GetRawInputData(m.LParam,0x10000005,packet,ref size,header)==header){
                    int type=Marshal.ReadInt32(packet);
                    int offset=(int)header;
                    size=64;
                    if(type==0 && GetRawInputData(m.LParam,0x10000003,packet,ref size,header)==header+24){
                        int flags=(ushort)Marshal.ReadInt16(packet,offset+4);
                        if((flags&63)!=0){
                            for(int i=0;i<3;i++){
                                if((flags&(1<<(2*i)))!=0)buttons|=1<<i;
                                if((flags&(2<<(2*i)))!=0)buttons&=~(1<<i);
                            }
                            RefreshFocus();Publish(false);
                        }
                    } else if(type==1){
                        RefreshFocus();
                        if(focus=="clear" && !fullscreen && unchecked((uint)(Environment.TickCount-GetMessageTime()))<300 &&
                            GetRawInputData(m.LParam,0x10000003,packet,ref size,header)==header+16){
                            int scan=(ushort)Marshal.ReadInt16(packet,offset),flags=Marshal.ReadInt16(packet,offset+2);
                            int vk=(ushort)Marshal.ReadInt16(packet,offset+6);
                            if(scan>0 && scan<128 && vk!=255){
                                int id=(flags&4)!=0?512+scan:((flags&2)!=0?256+scan:scan);
                                if((flags&1)==0)caps.Add(id);else caps.Remove(id);
                            }
                        }
                        Publish(false);
                    }
                }
            }
            base.WndProc(ref m);
        }
    }
    [MTAThread] static void Main(string[] args) {
        SetProcessDPIAware();
        var window=new InputWindow(int.Parse(args[0]),args);
        Application.Run();
        GC.KeepAlive(window);
    }
}

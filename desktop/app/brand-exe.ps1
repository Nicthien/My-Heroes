# Puts the game's icon and name on the generic Electron program.
param([string]$Exe, [string]$Icon, [string]$Version)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.ComponentModel; using System.IO; using System.Runtime.InteropServices; using System.Text;
public static class Brand {
  delegate bool NameProc(IntPtr m, IntPtr type, IntPtr name, IntPtr p);
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr LoadLibraryEx(string f, IntPtr h, uint flags);
  [DllImport("kernel32")] static extern bool FreeLibrary(IntPtr m);
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool EnumResourceNames(IntPtr m, IntPtr type, NameProc p, IntPtr l);
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr BeginUpdateResource(string f, bool delete);
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, int size);
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool EndUpdateResource(IntPtr h, bool discard);
  const ushort Lang = 1033;
  static void Check(bool ok) { if (!ok) throw new Win32Exception(Marshal.GetLastWin32Error()); }
  static byte[] Block(string key, byte[] value, int valueLength, bool text, params byte[][] children) {
    var s = new MemoryStream(); var w = new BinaryWriter(s, Encoding.Unicode);
    w.Write((ushort)0); w.Write((ushort)valueLength); w.Write((ushort)(text ? 1 : 0)); w.Write(Encoding.Unicode.GetBytes(key + "\0"));
    while (s.Length % 4 != 0) w.Write((byte)0);
    w.Write(value);
    foreach (var c in children) { while (s.Length % 4 != 0) w.Write((byte)0); w.Write(c); }
    var b = s.ToArray(); BitConverter.GetBytes((ushort)b.Length).CopyTo(b, 0); return b;
  }
  static byte[] Text(string key, string value) { return Block(key, Encoding.Unicode.GetBytes(value + "\0"), value.Length + 1, true); }
  public static void Apply(string exe, string icon, string version) {
    var groups = new List<IntPtr>(); var names = new List<string>();
    var m = LoadLibraryEx(exe, IntPtr.Zero, 2); Check(m != IntPtr.Zero);
    EnumResourceNames(m, (IntPtr)14, (a, t, n, p) => { if ((long)n >> 16 == 0) groups.Add(n); else names.Add(Marshal.PtrToStringUni(n)); return true; }, IntPtr.Zero);
    FreeLibrary(m);
    foreach (var n in names) groups.Add(Marshal.StringToHGlobalUni(n));
    if (groups.Count == 0) throw new Exception("no icon to replace");
    var v = version.Split('-')[0].Split('.'); uint ms = (uint.Parse(v[0]) << 16) | uint.Parse(v[1]), ls = uint.Parse(v[2]) << 16;
    var f = new MemoryStream(); var fw = new BinaryWriter(f);
    foreach (var x in new uint[] { 0xFEEF04BD, 0x10000, ms, ls, ms, ls, 0x3F, 0, 0x40004, 1, 0, 0, 0 }) fw.Write(x);
    var info = Block("VS_VERSION_INFO", f.ToArray(), 52, false,
      Block("StringFileInfo", new byte[0], 0, true, Block("040904b0", new byte[0], 0, true,
        Text("CompanyName", "NTH Studio"), Text("FileDescription", "My Heroes"), Text("FileVersion", version), Text("InternalName", "My Heroes"),
        Text("LegalCopyright", "Copyright (c) 2026 Nicolas Thiennet"), Text("OriginalFilename", "My Heroes.exe"), Text("ProductName", "My Heroes"), Text("ProductVersion", version))),
      Block("VarFileInfo", new byte[0], 0, true, Block("Translation", new byte[] { 9, 4, 0xB0, 4 }, 4, false)));
    var ico = File.ReadAllBytes(icon); int count = BitConverter.ToUInt16(ico, 4);
    var g = new MemoryStream(); var gw = new BinaryWriter(g); gw.Write(ico, 0, 6);
    var h = BeginUpdateResource(exe, false); Check(h != IntPtr.Zero);
    for (int i = 0; i < count; i++) {
      int e = 6 + i * 16, size = BitConverter.ToInt32(ico, e + 8); var image = new byte[size];
      Array.Copy(ico, BitConverter.ToInt32(ico, e + 12), image, 0, size);
      gw.Write(ico, e, 12); gw.Write((ushort)(i + 1));
      Check(UpdateResource(h, (IntPtr)3, (IntPtr)(i + 1), Lang, image, size));
    }
    foreach (var n in groups) Check(UpdateResource(h, (IntPtr)14, n, Lang, g.ToArray(), (int)g.Length));
    Check(UpdateResource(h, (IntPtr)16, (IntPtr)1, Lang, info, info.Length));
    Check(EndUpdateResource(h, false));
  }
}
'@
[Brand]::Apply((Resolve-Path -LiteralPath $Exe).Path, (Resolve-Path -LiteralPath $Icon).Path, $Version)

# Makes PostgreSQL read Windows paths as UTF-8. Without it, the game cannot start
# for a Windows user whose name has an accent or is not written in Latin letters.
# The publisher's signature no longer matches a modified file, so it is removed.
param([string]$Manifest, [string]$Folder, [string[]]$Names)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.ComponentModel; using System.IO; using System.Runtime.InteropServices;
public static class ManifestResource {
  [DllImport("imagehlp", SetLastError=true)] static extern bool ImageRemoveCertificate(IntPtr file, uint index);
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr BeginUpdateResource(string f, bool delete);
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, int size);
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool EndUpdateResource(IntPtr h, bool discard);
  static void Check(bool ok) { if (!ok) throw new Win32Exception(Marshal.GetLastWin32Error()); }
  public static void Embed(string exe, string manifest) {
    using (var f = new FileStream(exe, FileMode.Open, FileAccess.ReadWrite)) Check(ImageRemoveCertificate(f.SafeFileHandle.DangerousGetHandle(), 0));
    var data = File.ReadAllBytes(manifest);
    var h = BeginUpdateResource(exe, false); Check(h != IntPtr.Zero);
    Check(UpdateResource(h, (IntPtr)24, (IntPtr)1, 1033, data, data.Length));
    Check(EndUpdateResource(h, false));
  }
}
'@
$manifestPath = (Resolve-Path -LiteralPath $Manifest).Path
foreach ($name in ($Names -split ',')) { [ManifestResource]::Embed((Resolve-Path -LiteralPath (Join-Path $Folder $name)).Path, $manifestPath) }

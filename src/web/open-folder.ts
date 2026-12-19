// SPDX-License-Identifier: MPL-2.0
import { spawn } from "node:child_process";
import fs from "node:fs";

/**
 * PowerShell script that shows a folder in Windows Explorer and brings that window to the front.
 * The app runs in the background, so Windows would leave a window it opens behind the browser
 * (foreground lock). The script reuses a window (or tab) already showing the folder, else opens one,
 * then restores it if minimized and brings it forward. The folder comes in SCTD_OPEN_DIR, never in the script text.
 */
export const FOREGROUND_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$d = [IO.Path]::GetFullPath($env:SCTD_OPEN_DIR).TrimEnd('\\')
Add-Type -Namespace Sctd -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
[DllImport("user32.dll")] public static extern void keybd_event(byte v, byte s, uint f, UIntPtr e);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p);
[DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
[DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
'@
$shell = New-Object -ComObject Shell.Application
function Find-Window {
  foreach ($w in $shell.Windows()) {
    $p = $null
    try { $p = $w.Document.Folder.Self.Path } catch {}
    if ($p -and $p.TrimEnd('\\') -eq $d) { return $w }
  }
}
$win = Find-Window
if (-not $win) {
  Start-Process explorer.exe -ArgumentList ('"' + $d + '"')
  for ($i = 0; $i -lt 50 -and -not $win; $i++) { Start-Sleep -Milliseconds 100; $win = Find-Window }
}
if ($win) {
  $h = [IntPtr]$win.HWND
  if ([Sctd.Win]::IsIconic($h)) { [void][Sctd.Win]::ShowWindow($h, 9) }
  # A key press lifts the foreground lock for this process; sharing input with the window in front
  # (AttachThreadInput) lets Windows hand the focus over.
  [Sctd.Win]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
  [Sctd.Win]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  $me = [Sctd.Win]::GetCurrentThreadId()
  $front = [Sctd.Win]::GetWindowThreadProcessId([Sctd.Win]::GetForegroundWindow(), [IntPtr]::Zero)
  $attached = $front -ne 0 -and $front -ne $me -and [Sctd.Win]::AttachThreadInput($me, $front, $true)
  [void][Sctd.Win]::BringWindowToTop($h)
  [void][Sctd.Win]::SetForegroundWindow($h)
  if ($attached) { [void][Sctd.Win]::AttachThreadInput($me, $front, $false) }
  # Last resort: minimize then restore, which Windows always brings forward.
  if ([Sctd.Win]::GetForegroundWindow() -ne $h) { [void][Sctd.Win]::ShowWindow($h, 6); [void][Sctd.Win]::ShowWindow($h, 9); [void][Sctd.Win]::SetForegroundWindow($h) }
}
`;

/** Arguments for powershell.exe: the script goes base64 (UTF-16LE), as -EncodedCommand expects. */
export function foregroundArgs(): string[] {
	return ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(FOREGROUND_SCRIPT, "utf16le").toString("base64")];
}

/** Opens `dir` in Windows Explorer, in front of the other windows. Falls back to plain explorer.exe if PowerShell fails. */
export function openFolderInFront(dir: string, run: typeof spawn = spawn): void {
	fs.mkdirSync(dir, { recursive: true });
	const plain = () => run("explorer.exe", [dir], { detached: true, stdio: "ignore", windowsHide: false }).unref();
	try {
		// Not detached: a detached PowerShell (no console) exits without bringing the window forward.
		const ps = run("powershell.exe", foregroundArgs(), { stdio: "ignore", windowsHide: true, env: { ...process.env, SCTD_OPEN_DIR: dir } });
		ps.on("error", plain);
		ps.unref();
	} catch {
		plain();
	}
}

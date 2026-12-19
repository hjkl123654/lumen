$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class LumenNativeClipboard {
  [DllImport("user32.dll")]
  public static extern uint GetClipboardSequenceNumber();
}
"@

function Send-Msg($obj) {
  $json = $obj | ConvertTo-Json -Compress -Depth 4
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $b64 = [Convert]::ToBase64String($bytes)
  [Console]::Out.WriteLine($b64)
  [Console]::Out.Flush()
}

$lastSeq = [LumenNativeClipboard]::GetClipboardSequenceNumber()
$lastText = $null
Send-Msg @{ ready = $true }

while ($true) {
  Start-Sleep -Milliseconds 1000
  try {
    $seq = [LumenNativeClipboard]::GetClipboardSequenceNumber()
    if ($seq -eq $lastSeq) { continue }
    $lastSeq = $seq

    if ([Windows.Forms.Clipboard]::ContainsData('ExcludeClipboardContentFromMonitorProcessing')) { continue }
    if ([Windows.Forms.Clipboard]::ContainsData('Clipboard Viewer Ignore')) { continue }

    if ([Windows.Forms.Clipboard]::ContainsText()) {
      $text = [Windows.Forms.Clipboard]::GetText()
      if ($null -ne $text -and $text -ne $lastText) {
        $lastText = $text
        Send-Msg @{ text = $text }
      }
    }
  } catch {
    # Clipboard may be temporarily locked by another application
  }
}

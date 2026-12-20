param([string]$Lang = '')

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

Add-Type -AssemblyName System.Runtime.WindowsRuntime

$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and
  $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await-WinRT($op, [Type]$resultType) {
  $task = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op))
  $task.Wait(-1) | Out-Null
  return $task.Result
}

function Send-Msg($obj) {
  $json = $obj | ConvertTo-Json -Compress -Depth 4
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $b64 = [Convert]::ToBase64String($bytes)
  [Console]::Out.WriteLine($b64)
  [Console]::Out.Flush()
}

$engine = $null
$available = @()
try {
  $availableObjs = @([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages)
  $available = @($availableObjs | ForEach-Object { $_.LanguageTag })

  $reqLang = if ($Lang) { $Lang.Trim() } else { '' }
  if ($reqLang -and $reqLang -ne 'auto') {
    $exactMatch = $availableObjs | Where-Object { $_.LanguageTag -ieq $reqLang } | Select-Object -First 1
    if ($null -eq $exactMatch) {
      $prefix = $reqLang.Split('-')[0]
      $exactMatch = $availableObjs | Where-Object { $_.LanguageTag -like "$prefix*" } | Select-Object -First 1
    }
    if ($null -ne $exactMatch) {
      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($exactMatch)
    } else {
      $lObj = New-Object Windows.Globalization.Language $reqLang
      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lObj)
    }
  }
  if ($null -eq $engine) {
    $zhLang = $availableObjs |
      Where-Object { $_.LanguageTag -like 'zh-Hans*' } |
      Select-Object -First 1
    if ($null -ne $zhLang) {
      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($zhLang)
    }
  }
  if ($null -eq $engine) {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  }
} catch {
  $engine = $null
}

if ($null -eq $engine) {
  Send-Msg @{ ready = $false; error = 'No Windows OCR language engine available'; available = $available }
  exit 0
}

$maxDim = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
Send-Msg @{ ready = $true; lang = $engine.RecognizerLanguage.LanguageTag; available = $available }

while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line.Trim()) { continue }

  $req = $null
  try {
    $reqJson = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line.Trim()))
    $req = $reqJson | ConvertFrom-Json
  } catch {
    Send-Msg @{ id = $null; ok = $false; error = 'invalid-request' }
    continue
  }

  $reqId = $req.id
  $imgPath = [string]$req.path

  $ms = $null
  $ras = $null
  $sb = $null
  $converted = $null

  try {
    if (-not (Test-Path -LiteralPath $imgPath)) {
      Send-Msg @{ id = $reqId; ok = $false; error = 'file-not-found' }
      continue
    }

    $bytes = [System.IO.File]::ReadAllBytes($imgPath)
    $ms = New-Object System.IO.MemoryStream(, $bytes)
    $ras = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($ms)

    $decoder = Await-WinRT ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)) ([Windows.Graphics.Imaging.BitmapDecoder])
    if ($decoder.PixelWidth -gt $maxDim -or $decoder.PixelHeight -gt $maxDim) {
      Send-Msg @{ id = $reqId; ok = $false; error = 'too-large' }
      continue
    }

    $sb = Await-WinRT ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $ocrResult = $null
    try {
      $ocrResult = Await-WinRT ($engine.RecognizeAsync($sb)) ([Windows.Media.Ocr.OcrResult])
    } catch {
      $converted = [Windows.Graphics.Imaging.SoftwareBitmap]::Convert($sb, [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8)
      $ocrResult = Await-WinRT ($engine.RecognizeAsync($converted)) ([Windows.Media.Ocr.OcrResult])
    }

    $lines = @($ocrResult.Lines | ForEach-Object { $_.Text })
    $text = ($lines -join "`n")
    Send-Msg @{ id = $reqId; ok = $true; text = $text }
  } catch {
    Send-Msg @{ id = $reqId; ok = $false; error = $_.Exception.Message }
  } finally {
    if ($null -ne $converted) { $converted.Dispose() }
    if ($null -ne $sb) { $sb.Dispose() }
    if ($null -ne $ras) { $ras.Dispose() }
    if ($null -ne $ms) { $ms.Dispose() }
  }
}

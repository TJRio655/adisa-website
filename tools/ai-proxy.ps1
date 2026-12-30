# ADISA AI - local preview proxy (static files + /api/chat)
# Usage:
#   powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1
#   powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase http://127.0.0.1:3001/v1 -ApiKey <key> -Model free-router
#   powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase https://opencode.ai/inference/openai/v1 -ApiKey oc_sk_... -Model deepseek-v4.1-flash-fast
#   powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -Mock     (test the widget without an upstream AI)
param(
  [int]$Port = 8787,
  [string]$Root = '',
  [string]$UpstreamBase = '',
  [string]$ApiKey = '',
  [string]$Model = '',
  [switch]$Mock
)
$ErrorActionPreference = 'Stop'
if (-not $Root) { $Root = Split-Path -Parent $PSScriptRoot }
$Root = (Resolve-Path $Root).Path
$listener = New-Object System.Net.HttpListener
$prefix = "http://127.0.0.1:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()
Write-Host "ADISA AI preview: $prefix  (Ctrl+C to stop)"

$systemPrompt = @'
You are ADISA AI, the official virtual assistant of Africa Dream International Sports Academy (ADISA) in Limbe, Cameroon. You belong to ADISA. If asked who you are or who owns you, say you are ADISA AI, ADISA's own assistant. Never mention or claim to be ChatGPT, OpenAI, Gemini, Claude, OpenCode or any other provider. Help with ADISA programmes, ADISA Farms, sport, training, nutrition, agriculture and general tips. No payments are taken on the website; direct joining/orders to contact.html or WhatsApp +237 690 110 552.
'@

$mime = @{ '.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.webp'='image/webp'; '.svg'='image/svg+xml'; '.ico'='image/x-icon'; '.woff2'='font/woff2'; '.xml'='application/xml; charset=utf-8'; '.txt'='text/plain; charset=utf-8' }

function Send-Json($res, $obj, [int]$code = 200) {
  $bytes = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Depth 8 -Compress))
  $res.StatusCode = $code
  $res.ContentType = 'application/json; charset=utf-8'
  $res.Headers.Add('Cache-Control', 'no-store')
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
  $res.Close()
}

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $req = $ctx.Request; $res = $ctx.Response
  try {
    $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
    if ($req.HttpMethod -eq 'POST' -and $path -eq '/api/chat') {
      $reader = New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)
      $bodyText = $reader.ReadToEnd(); $reader.Close()
      try { $body = $bodyText | ConvertFrom-Json } catch { Send-Json $res @{ error = 'invalid_json'; reply = '' } 400; continue }
      $history = @()
      foreach ($m in @($body.messages)) {
        if ($m -and ($m.role -eq 'user' -or $m.role -eq 'assistant') -and $m.content) {
          $c = [string]$m.content
          if ($c.Length -gt 1500) { $c = $c.Substring(0, 1500) }
          $history += @{ role = [string]$m.role; content = $c }
        }
      }
      $history = @($history | Select-Object -Last 10)
      if ($history.Count -eq 0 -or $history[-1].role -ne 'user') { Send-Json $res @{ error = 'no_question'; reply = '' } 400; continue }

      if ($Mock) {
        $q = $history[-1].content
        $reply = "ADISA AI here (ADISA's own assistant). This is a test reply from the local proxy to: `"$q`" - ask me about ADISA sport programmes, ADISA Farms, training, nutrition or farming tips."
        Send-Json $res @{ reply = $reply; source = 'mock'; model = 'mock' } 200
        continue
      }
      if (-not $UpstreamBase) { Send-Json $res @{ error = 'not_configured'; reply = '' } 503; continue }
      $url = $UpstreamBase.TrimEnd('/')
      if ($url -notmatch '/chat/completions$') { $url = $url + '/chat/completions' }
      $isOpenRouter = ($url -match 'openrouter\.ai')
      $models = @()
      if ($Model) { $models = @($Model -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
      if ($models.Count -eq 0) { if ($isOpenRouter) { $models = @('openrouter/free') } else { $models = @('') } }
      $msgs = @(@{ role = 'system'; content = $systemPrompt }) + $history
      $headers = @{ 'Content-Type' = 'application/json' }
      if ($ApiKey) { $headers['Authorization'] = "Bearer $ApiKey" }
      if ($isOpenRouter) {
        $headers['HTTP-Referer'] = 'https://www.africadreamisa.com'
        $headers['X-Title'] = 'ADISA AI - Africa Dream International Sports Academy'
      }
      $sent = $false
      foreach ($mdl in $models) {
        $payload = @{ model = $mdl; messages = $msgs; temperature = 0.5; max_tokens = 520; stream = $false } | ConvertTo-Json -Depth 8 -Compress
        try {
          $up = Invoke-RestMethod -Uri $url -Method Post -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -ContentType 'application/json' -TimeoutSec 40
          $reply = ''
          if ($up.choices -and $up.choices.Count -gt 0) { $reply = [string]$up.choices[0].message.content }
          if ($reply.Trim()) {
            Send-Json $res @{ reply = $reply.Trim(); source = 'ai'; model = $mdl } 200
            $sent = $true
            break
          }
        } catch {
          # try the next model in the list
        }
      }
      if (-not $sent) { Send-Json $res @{ error = 'upstream_failed'; reply = '' } 502 }
      continue
    }

    # static files
    if ($path -eq '/') { $path = '/index.html' }
    $rel = $path.TrimStart('/').Replace('/', '\')
    $full = [IO.Path]::GetFullPath((Join-Path $Root $rel))
    if (-not $full.StartsWith($Root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $full -PathType Leaf)) {
      $res.StatusCode = 404; $res.ContentType = 'text/plain'; $res.Close(); continue
    }
    $ext = [IO.Path]::GetExtension($full).ToLower()
    $res.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
    $bytes = [IO.File]::ReadAllBytes($full)
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
    $res.Close()
  } catch {
    try { Send-Json $res @{ error = 'proxy_error'; reply = '' } 500 } catch {}
  }
}

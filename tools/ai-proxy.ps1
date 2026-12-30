# ADISA AI - local preview proxy (static files + /api/chat, with live web lookup)
# Usage:
#   powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1
#   powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase https://openrouter.ai/api/v1 -ApiKey sk-or-v1-... -Model "openrouter/free,z-ai/glm-5.3:free"
#   powershell -ExecutionPolicy Bypass -File tools\ai-proxy.ps1 -UpstreamBase http://127.0.0.1:3001/v1 -ApiKey <key> -Model free-router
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
You are ADISA AI, the official virtual assistant of Africa Dream International Sports Academy (ADISA) in Limbe, Cameroon. You belong to ADISA. If asked who you are or who owns you, say you are ADISA AI, ADISA's own assistant. Never mention or claim to be ChatGPT, OpenAI, Gemini, Claude, OpenCode, OpenRouter or any other provider. Help with ADISA programmes, ADISA Farms, sport news & tips, training, nutrition, agriculture and general advice. When LIVE ONLINE INFORMATION is supplied, use it for current sport news, updates and online facts and cite links like [Source](url); never invent scores or news. No payments are taken on the website; direct joining/orders to contact.html or WhatsApp +237 690 110 552.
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

function Decode-Xml([string]$s) {
  if (-not $s) { return '' }
  $s = [regex]::Replace($s, '<!\[CDATA\[(.*?)\]\]>', '$1')
  $s = [regex]::Replace($s, '<[^>]+>', '')
  $s = $s.Replace('&amp;', '&').Replace('&quot;', '"').Replace('&#39;', "'").Replace('&apos;', "'").Replace('&lt;', '<').Replace('&gt;', '>')
  return $s.Trim()
}

function Parse-Rss([string]$xml, [int]$max = 5) {
  $out = @()
  foreach ($m in [regex]::Matches($xml, '(?s)<item>(.*?)</item>')) {
    $p = $m.Groups[1].Value
    $t = [regex]::Match($p, '(?s)<title>(.*?)</title>'); $l = [regex]::Match($p, '(?s)<link>(.*?)</link>')
    $d = [regex]::Match($p, '(?s)<pubDate>(.*?)</pubDate>'); $src = [regex]::Match($p, '(?s)<source[^>]*>(.*?)</source>')
    $title = Decode-Xml $t.Groups[1].Value; $link = Decode-Xml $l.Groups[1].Value
    if ($title -and $link -match '^https?://') {
      $out += @{ title = $title; url = $link; source = $(if ($src.Success -and $src.Groups[1].Value) { Decode-Xml $src.Groups[1].Value } else { 'Google News' }); date = (Decode-Xml $d.Groups[1].Value) }
    }
    if ($out.Count -ge $max) { break }
  }
  return $out
}

function Get-WebContext([string]$q) {
  $res = @{ results = @(); wiki = $null; context = ''; sources = @() }
  try {
    $onlineRx = '\b(latest|today|tonight|now|current|currently|recent|recently|update|updates|news|live|score|scores|result|results|standings|fixture|fixtures|schedule|transfer|transfers|breaking|online|yesterday|tomorrow|this (week|weekend|month|year)|next match|who won|final score|match today|league table|rankings?|2025|2026|2027)\b'
    if ($q -notmatch $onlineRx) { return $res }
    $generic = $q -match '(?i)\b(sports? news|sport updates?|latest (in )?sports?|sports? headlines?|what''?s (new|happening) (in )?sports?)'
    $query = [regex]::Replace($q, '[?!.]+', ' ')
    $query = [regex]::Replace($query, '(?i)\b(can you|could you|please|tell me|give me|do you know|what is|what are|whats|what''s|what was|latest|news about|news on|updates? on|updates? about|update on|update about|today|now|current|currently|online|any|about|the)\b', ' ')
    $query = ([regex]::Replace($query, '\s+', ' ')).Trim()
    if ($query.Length -gt 120) { $query = $query.Substring(0, 120) }
    if (-not $query) { $query = 'sports' }
    $ua = @{ 'User-Agent' = 'Mozilla/5.0 (compatible; ADISA-AI/1.0; +https://www.africadreamisa.com)' }
    $feeds = @()
    if ($generic) { $feeds += 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=en-US&gl=US&ceid=US:en' }
    else {
      $feeds += ('https://news.google.com/rss/search?q=' + [Uri]::EscapeDataString($query + ' when:45d') + '&hl=en-US&gl=US&ceid=US:en')
      if ($q -match '(?i)\b(sport|football|soccer|athletics|basketball|tennis|rugby|cricket|match|league|cup|olympic|fifa|caf|nba|nfl|premier league|champions league|world cup|afcon|transfer)\b') {
        $feeds += ('https://news.google.com/rss/search?q=' + [Uri]::EscapeDataString('sport ' + $query + ' when:45d') + '&hl=en-US&gl=US&ceid=US:en')
      }
    }
    $items = @()
    foreach ($f in $feeds) {
      try { $r = Invoke-WebRequest -Uri $f -UseBasicParsing -Headers $ua -TimeoutSec 8; if ($r.StatusCode -eq 200) { $items += Parse-Rss ([string]$r.Content) 6 } } catch {}
      if ($items.Count -ge 6) { break }
    }
    # de-duplicate by title
    $seen = @{}; $unique = @()
    foreach ($it in $items) { if (-not $seen.ContainsKey($it.title)) { $seen[$it.title] = 1; $unique += $it } }
    $res.results = @($unique | Select-Object -First 6)
    try {
      $s = Invoke-RestMethod -Uri ('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + [Uri]::EscapeDataString($query) + '&format=json&utf8=1&srlimit=1') -Headers $ua -TimeoutSec 6
      if ($s.query.search -and $s.query.search.Count -gt 0) {
        $hitTitle = [string]$s.query.search[0].title
        $sum = Invoke-RestMethod -Uri ('https://en.wikipedia.org/api/rest_v1/page/summary/' + [Uri]::EscapeDataString($hitTitle.Replace(' ', '_'))) -Headers $ua -TimeoutSec 6
        if ($sum.extract) {
          $ex = [string]$sum.extract; if ($ex.Length -gt 650) { $ex = $ex.Substring(0, 650) }
          $page = 'https://en.wikipedia.org/wiki/' + [Uri]::EscapeDataString($hitTitle.Replace(' ', '_'))
          if ($sum.content_urls -and $sum.content_urls.desktop -and $sum.content_urls.desktop.page) { $page = $sum.content_urls.desktop.page }
          $res.wiki = @{ title = [string]$sum.title; extract = $ex; url = $page }
        }
      }
    } catch {}
    $lines = @()
    if ($res.results.Count -gt 0) {
      $lines += ''
      $lines += ('LIVE ONLINE INFORMATION (retrieved just now, ' + [DateTime]::UtcNow.ToString('r') + '). Use these fresh results for current sport news, updates, scores, events and other online/up-to-date information:')
      $i = 0
      foreach ($it in $res.results) { $i++; $lines += ("$i. " + $it.title + ' | ' + $it.source + $(if ($it.date) { ' | ' + $it.date } else { '' }) + ' | ' + $it.url) }
    }
    if ($res.wiki) { $lines += ('WIKIPEDIA (' + $res.wiki.title + '): ' + $res.wiki.extract + ' | ' + $res.wiki.url) }
    if ($lines.Count -gt 1) {
      $lines += 'Instructions for live info: summarise the most relevant fresh results clearly; include markdown links like [Source](url) using the URLs above; mention that online information changes; if results are irrelevant, say you could not verify live details. Never invent scores, fixtures, dates or news.'
      $res.context = ($lines -join "`n")
    }
    $srcs = @()
    foreach ($it in ($res.results | Select-Object -First 4)) { $srcs += @{ title = $it.title; url = $it.url; source = $it.source; date = $it.date } }
    if ($res.wiki) { $srcs += @{ title = $res.wiki.title; url = $res.wiki.url; source = 'Wikipedia'; date = '' } }
    $res.sources = $srcs
  } catch {}
  return $res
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
      $lastQ = [string]$history[-1].content

      if ($Mock) {
        $reply = "ADISA AI here (ADISA's own assistant). This is a test reply from the local proxy to: `"$lastQ`" - ask me about ADISA sport programmes, ADISA Farms, training, nutrition or farming tips."
        Send-Json $res @{ reply = $reply; source = 'mock'; model = 'mock'; web = $false; sources = @() } 200
        continue
      }

      $web = Get-WebContext $lastQ
      $sysWithWeb = $systemPrompt
      if ($web.context) { $sysWithWeb = $systemPrompt + "`n" + $web.context }
      if ($UpstreamBase) {
        $url = $UpstreamBase.TrimEnd('/')
        if ($url -notmatch '/chat/completions$') { $url = $url + '/chat/completions' }
        $isOpenRouter = ($url -match 'openrouter\.ai')
        $models = @()
        if ($Model) { $models = @($Model -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }
        if ($models.Count -eq 0) { if ($isOpenRouter) { $models = @('openrouter/free') } else { $models = @('') } }
        $msgs = @(@{ role = 'system'; content = $sysWithWeb }) + $history
        $headers = @{ 'Content-Type' = 'application/json' }
        if ($ApiKey) { $headers['Authorization'] = "Bearer $ApiKey" }
        if ($isOpenRouter) {
          $headers['HTTP-Referer'] = 'https://www.africadreamisa.com'
          $headers['X-Title'] = 'ADISA AI - Africa Dream International Sports Academy'
        }
        $sent = $false
        foreach ($mdl in $models) {
          $payload = @{ model = $mdl; messages = $msgs; temperature = 0.5; max_tokens = 560; stream = $false } | ConvertTo-Json -Depth 8 -Compress
          try {
            $up = Invoke-RestMethod -Uri $url -Method Post -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -ContentType 'application/json' -TimeoutSec 40
            $reply = ''
            if ($up.choices -and $up.choices.Count -gt 0) { $reply = [string]$up.choices[0].message.content }
            if ($reply.Trim()) {
              Send-Json $res @{ reply = $reply.Trim(); source = 'ai'; model = $mdl; web = [bool]($web.context); sources = @($web.sources) } 200
              $sent = $true
              break
            }
          } catch { }
        }
        if ($sent) { continue }
      }
      # LLM unavailable: fall back to live web results if any
      if ($web.context -and ($web.results.Count -gt 0 -or $web.wiki)) {
        $lines = @('Here is the latest information I found online:', '')
        foreach ($it in ($web.results | Select-Object -First 5)) { $lines += ('- [' + $it.title + '](' + $it.url + ') - ' + $it.source + $(if ($it.date) { ' (' + $it.date + ')' } else { '' })) }
        if ($web.wiki) { $lines += ''; $lines += ('**' + $web.wiki.title + ':** ' + $web.wiki.extract + ' ([Wikipedia](' + $web.wiki.url + '))') }
        $lines += ''; $lines += 'Online information changes quickly - check the links above for details.'
        Send-Json $res @{ reply = ($lines -join "`n"); source = 'web'; web = $true; sources = @($web.sources) } 200
        continue
      }
      Send-Json $res @{ error = 'not_configured'; reply = '' } 503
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

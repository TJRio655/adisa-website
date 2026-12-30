# ADISA static site builder
# Usage:  powershell -ExecutionPolicy Bypass -File tools\build.ps1

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'src'
$partials = Join-Path $src 'partials'
$pagesDir = Join-Path $src 'pages'

function Read-Utf8([string]$path) {
  return [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)
}

function Write-Utf8([string]$path, [string]$text) {
  $enc = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($path, $text, $enc)
}

# Wrap every visible "&" (encoded as &amp; in source text nodes) with a styled
# calligraphic ampersand span. Head, tags, attributes and scripts are skipped.
function Add-StyledAmps([string]$html) {
  $headEnd = $html.IndexOf('</head>')
  if ($headEnd -lt 0) { return $html }
  $cut = $headEnd + 7
  $head = $html.Substring(0, $cut)
  $body = $html.Substring($cut)
  $rx = [regex]'(?s)<script\b.*?</script>|<[^>]+>'
  $sb = New-Object System.Text.StringBuilder
  $pos = 0
  foreach ($m in $rx.Matches($body)) {
    if ($m.Index -gt $pos) {
      $chunk = $body.Substring($pos, $m.Index - $pos)
      if ($chunk.Contains('&amp;')) { $chunk = $chunk.Replace('&amp;', '<span class="amp">&amp;</span>') }
      [void]$sb.Append($chunk)
    }
    [void]$sb.Append($m.Value)
    $pos = $m.Index + $m.Length
  }
  if ($pos -lt $body.Length) {
    $chunk = $body.Substring($pos)
    if ($chunk.Contains('&amp;')) { $chunk = $chunk.Replace('&amp;', '<span class="amp">&amp;</span>') }
    [void]$sb.Append($chunk)
  }
  return $head + $sb.ToString()
}

$layout = Read-Utf8 (Join-Path $src 'layout.html')
$header = Read-Utf8 (Join-Path $partials 'header.html')
$footer = Read-Utf8 (Join-Path $partials 'footer.html')
$rail   = Read-Utf8 (Join-Path $partials 'rail.html')
$chat   = Read-Utf8 (Join-Path $partials 'chat.html')
$ai     = Read-Utf8 (Join-Path $partials 'ai.html')
$icons  = Read-Utf8 (Join-Path $partials 'icons.html')

$pageOrder = @('home','about','sport','football','athletics','be-the-next','rtcs','agriculture','livestock','crops','projects','csd','coaching','research','community','stories','story-good-food','story-floorball-douala','story-athletics-club','story-be-the-next','story-coaching-course','story-adfc-u8-u10','story-adfc-u18','story-scouting-kribi','story-conservation','story-bosphorus','story-dubai-2019','gallery','contact','policies')
$siteBase = 'https://www.africadreamisa.com/'
$sitemapUrls = New-Object System.Collections.ArrayList

foreach ($slug in $pageOrder) {
  $file = if ($slug -eq 'home') { 'index' } else { $slug }
  $raw = Read-Utf8 (Join-Path $pagesDir "$file.html")
  $meta = @{ TITLE = 'ADISA'; DESC = ''; OG = 'assets/img/hero-football.jpg'; PRELOAD = ''; HEAD = ''; NAV = '' }
  $lines = $raw -split "`r?`n"
  $bodyStart = 0
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^<!--@(\w+):\s?(.*?)-->$') {
      $key = $Matches[1].ToUpper()
      if ($meta.ContainsKey($key)) { $meta[$key] = $Matches[2] } else { $meta[$key] = $Matches[2] }
      $bodyStart = $i + 1
    } else {
      # allow a single blank line between meta and body
      if ($lines[$i].Trim() -eq '' -and $i -eq $bodyStart) { $bodyStart = $i + 1; continue }
      break
    }
  }
  $body = ($lines[$bodyStart..($lines.Count - 1)] -join "`n").Trim()

  # Active states for current page (sub-pages may point at a parent nav item via @NAV)
  $navSlug = if ($meta['NAV']) { $meta['NAV'] } else { $slug }
  $current = if ($slug -eq $navSlug) { 'aria-current="page"' } else { 'aria-current="true"' }
  $h = $header
  $h = $h.Replace("class=`"nav-link`" data-nav=`"$navSlug`"", "class=`"nav-link is-active`" $current data-nav=`"$navSlug`"")
  $h = $h.Replace("class=`"m-link`" data-mnav=`"$navSlug`"", "class=`"m-link is-active`" $current data-mnav=`"$navSlug`"")
  $h = $h.Replace("class=`"d-link`" data-dnav=`"$navSlug`"", "class=`"d-link is-active`" $current data-dnav=`"$navSlug`"")

  # Absolute URLs for canonical, Open Graph and sitemap
  $outFile = if ($slug -eq 'home') { 'index' } else { $slug }
  $canonical = $siteBase + $outFile + '.html'
  $og = $meta['OG']
  $ogAbs = if ($og -match '^https?://') { $og } else { $siteBase + $og.TrimStart('/') }
  [void]$sitemapUrls.Add(@{ Loc = $canonical; Slug = $slug })

  $out = $layout
  $out = $out.Replace('{{TITLE}}', $meta['TITLE'])
  $out = $out.Replace('{{DESC}}', $meta['DESC'])
  $out = $out.Replace('{{OGIMAGE}}', $meta['OG'])
  $out = $out.Replace('{{OGABS}}', $ogAbs)
  $out = $out.Replace('{{CANONICAL}}', $canonical)
  $out = $out.Replace('{{PAGE}}', $slug)
  $out = $out.Replace('{{PRELOAD}}', $meta['PRELOAD'])
  $out = $out.Replace('{{HEAD}}', $meta['HEAD'])
  $out = $out.Replace('{{ICONS}}', $icons)
  $out = $out.Replace('{{HEADER}}', $h.Trim())
  $out = $out.Replace('{{BODY}}', $body)
  $out = $out.Replace('{{FOOTER}}', $footer.Trim())
  $out = $out.Replace('{{RAIL}}', $rail.Trim())
  $out = $out.Replace('{{CHAT}}', $chat.Trim())
  $out = $out.Replace('{{AI}}', $ai.Trim())
  $out = Add-StyledAmps $out

  if ($out -match '\{\{[A-Z_]+\}\}') {
    Write-Warning "Unresolved token in $file.html : $($Matches[0])"
  }

  $target = Join-Path $root "$file.html"
  Write-Utf8 $target $out
  Write-Host "Built $file.html ($([Math]::Round($out.Length / 1024)) KB)"
}

# ---------- sitemap.xml ----------
$today = (Get-Date).ToString('yyyy-MM-dd')
$hubPages = @('home','about','sport','agriculture','projects','stories','gallery','contact')
$lowPages = @('policies')
$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine('<?xml version="1.0" encoding="UTF-8"?>')
[void]$sb.AppendLine('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
foreach ($u in $sitemapUrls) {
  $slug = $u.Slug
  $priority = if ($slug -eq 'home') { '1.0' } elseif ($hubPages -contains $slug) { '0.9' } elseif ($lowPages -contains $slug) { '0.3' } elseif ($slug -like 'story-*') { '0.7' } else { '0.8' }
  $freq = if ($slug -eq 'home') { 'weekly' } elseif ($hubPages -contains $slug) { 'monthly' } else { 'yearly' }
  [void]$sb.AppendLine('  <url>')
  [void]$sb.AppendLine('    <loc>' + $u.Loc + '</loc>')
  [void]$sb.AppendLine('    <lastmod>' + $today + '</lastmod>')
  [void]$sb.AppendLine('    <changefreq>' + $freq + '</changefreq>')
  [void]$sb.AppendLine('    <priority>' + $priority + '</priority>')
  [void]$sb.AppendLine('  </url>')
}
[void]$sb.AppendLine('</urlset>')
Write-Utf8 (Join-Path $root 'sitemap.xml') $sb.ToString()
Write-Host "Wrote sitemap.xml ($($sitemapUrls.Count) URLs)"

Write-Host 'Done.'

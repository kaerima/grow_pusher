# Scans audio/bgm/* and audio/se/* for audio files with any filename
# and regenerates ../js/audio-manifest.js (UTF-8 without BOM).

$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
$outPath = Join-Path $projectRoot 'js\audio-manifest.js'

$allowedExts = @('.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm')

$slots = @(
  @{ key = 'bgm_white';   rel = 'bgm/white' },
  @{ key = 'bgm_blue';    rel = 'bgm/blue' },
  @{ key = 'bgm_yellow';  rel = 'bgm/yellow' },
  @{ key = 'bgm_purple';  rel = 'bgm/purple' },
  @{ key = 'bgm_green';   rel = 'bgm/green' },
  @{ key = 'bgm_red';     rel = 'bgm/red' },
  @{ key = 'bgm_gold';    rel = 'bgm/gold' },
  @{ key = 'bgm_rainbow'; rel = 'bgm/rainbow' },
  @{ key = 'bgm_kruun';             rel = 'bgm/kruun' },
  @{ key = 'bgm_jpc';               rel = 'bgm/jpc' },
  @{ key = 'bgm_rainbow_jpc';       rel = 'bgm/rainbow_jpc' },
  @{ key = 'bgm_grow_jp_payout';    rel = 'bgm/grow_jp_payout' },
  @{ key = 'bgm_rainbow_jp_payout'; rel = 'bgm/rainbow_jp_payout' },
  @{ key = 'se_medal';              rel = 'se/medal' },
  @{ key = 'se_payout';            rel = 'se/payout' },
  @{ key = 'se_win';                rel = 'se/win' },
  @{ key = 'se_lottery_win';        rel = 'se/lottery_win' },
  @{ key = 'se_rainbow_jpc_win';    rel = 'se/rainbow_jpc_win' },
  @{ key = 'se_slot_win';           rel = 'se/slot_win' },
  @{ key = 'se_slot_start';        rel = 'se/slot_start' },
  @{ key = 'se_slot_stop';         rel = 'se/slot_stop' },
  @{ key = 'se_slot_reach';        rel = 'se/slot_reach' },
  @{ key = 'se_slot_tease';        rel = 'se/slot_tease' },
  @{ key = 'se_slot_reverse_start'; rel = 'se/slot_reverse_start' },
  @{ key = 'se_slot_reverse_stop';  rel = 'se/slot_reverse_stop' },
  @{ key = 'se_chucker';           rel = 'se/chucker' },
  @{ key = 'se_kruun_chucker';     rel = 'se/kruun_chucker' },
  @{ key = 'se_jpc_pole';          rel = 'se/jpc_pole' },
  @{ key = 'se_evolve';            rel = 'se/evolve' },
  @{ key = 'se_reset';             rel = 'se/reset' },
  @{ key = 'se_jp';                rel = 'se/jp' }
)

$lines = New-Object System.Collections.Generic.List[string]
$lines.Add('/**')
$lines.Add(' * @file audio-manifest.js')
$lines.Add(' * @description Auto-generated list of audio files under audio/bgm/* and audio/se/*.')
$lines.Add(' *              Run audio/update_audio_list.bat after adding or removing audio files.')
$lines.Add(' */')
$lines.Add('(function initAudioManifest(global) {')
$lines.Add("  'use strict';")
$lines.Add('')
$lines.Add('  global.GrowPusherAudioManifest = {')

$totalFiles = 0
for ($i = 0; $i -lt $slots.Count; $i++) {
  $slot = $slots[$i]
  $dirPath = Join-Path $scriptDir ($slot.rel -replace '/', '\')
  if (-not (Test-Path -LiteralPath $dirPath)) {
    New-Item -ItemType Directory -Force -Path $dirPath | Out-Null
  }

  $found = @(Get-ChildItem -LiteralPath $dirPath -File | Where-Object {
    $allowedExts -contains $_.Extension.ToLowerInvariant()
  } | Sort-Object Name)

  $urls = @()
  foreach ($f in $found) {
    $encoded = [System.Uri]::EscapeDataString($f.Name)
    $urls += "'./audio/" + $slot.rel + "/" + $encoded + "'"
  }

  $totalFiles += $urls.Count
  $comma = if ($i -lt $slots.Count - 1) { ',' } else { '' }
  $joined = $urls -join ', '
  $lines.Add("    $($slot.key): [$joined]$comma")
  Write-Host ("  {0,-12} : {1} file(s)" -f $slot.key, $urls.Count)
}

$lines.Add('  };')
$lines.Add('})(window);')

$content = ($lines -join "`r`n") + "`r`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($outPath, $content, $utf8NoBom)

Write-Host ""
Write-Host ("Done! Registered {0} audio file(s) -> {1}" -f $totalFiles, $outPath)

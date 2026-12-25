# Creates one year of synthetic data for a photo sharing app. Every user, photo and number is invented.
# The random seed is fixed, so running it again gives the same files. Takes about a minute.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
$rng = New-Object System.Random 7
$inv = [Globalization.CultureInfo]::InvariantCulture
$utf8 = New-Object Text.UTF8Encoding $false
$start = [datetime]'2025-01-01'
$end = [datetime]'2026-01-01'     # the last day in the data is 2025-12-31
$fmt = 'yyyy-MM-dd HH:mm:ss'

function Get-Weighted($items, [double[]]$weights) {
  $sum = 0.0; foreach ($w in $weights) { $sum += $w }
  $x = $rng.NextDouble() * $sum
  for ($i = 0; $i -lt $weights.Length; $i++) { $x -= $weights[$i]; if ($x -le 0) { return $items[$i] } }
  $items[$items.Count - 1]
}
function Get-Normal { [math]::Sqrt(-2 * [math]::Log(1 - $rng.NextDouble())) * [math]::Cos(2 * [math]::PI * $rng.NextDouble()) }

# share = share of signups, silent = chance that the user never posts, cost = INR per signup
$channels = [ordered]@{
  'Organic search'  = @{ share = 0.34; silent = 0.24; cost = 0 }
  'Friend referral' = @{ share = 0.20; silent = 0.15; cost = 0 }
  'Paid social ads' = @{ share = 0.28; silent = 0.56; cost = 90 }
  'Influencer'      = @{ share = 0.18; silent = 0.25; cost = 130 }
}
$chNames = @($channels.Keys); $chShare = [double[]]($chNames | ForEach-Object { $channels[$_].share })

# Signups per day: the app grows through the year, and Thursday and Sunday are the strongest days
$dayWeight = @{ Monday = 0.90; Tuesday = 0.95; Wednesday = 1.00; Thursday = 1.50; Friday = 1.00; Saturday = 1.05; Sunday = 1.35 }
$days = @(); $dw = @()
for ($d = $start; $d -lt $end; $d = $d.AddDays(1)) { $days += $d; $dw += $dayWeight["$($d.DayOfWeek)"] * (1 + 0.9 * $d.DayOfYear / 365) }
$cum = New-Object 'double[]' $days.Count; $t = 0.0
for ($i = 0; $i -lt $days.Count; $i++) { $t += $dw[$i]; $cum[$i] = $t }

$people = New-Object Collections.Generic.List[object]
for ($i = 0; $i -lt 1982; $i++) {
  $k = [Array]::BinarySearch($cum, $rng.NextDouble() * $t); if ($k -lt 0) { $k = -bnot $k }
  $ch = Get-Weighted $chNames $chShare
  $people.Add([pscustomobject]@{ at = $days[$k].AddSeconds($rng.Next(86400)); channel = $ch; bot = $false })
}
# 18 automated accounts that like almost everything and never post
for ($i = 0; $i -lt 18; $i++) { $people.Add([pscustomobject]@{ at = $start.AddDays(60 + $rng.Next(200)).AddSeconds($rng.Next(86400)); channel = 'Organic search'; bot = $true }) }
$people = @($people | Sort-Object at)
$n = $people.Count

$users = New-Object Text.StringBuilder "user_id,username,created_at,channel`n"
$joined = New-Object 'datetime[]' $n; $act = New-Object 'double[]' $n; $bots = @()
$photos = New-Object Collections.Generic.List[object]
$hours = 0..23; $hourW = [double[]](1,1,1,1,1,2,4,6,6,5,5,6,7,6,5,5,6,8,11,13,12,9,5,2)
for ($i = 0; $i -lt $n; $i++) {
  $p = $people[$i]; $joined[$i] = $p.at
  [void]$users.Append("$($i + 1),user_$(($i + 1).ToString('0000')),$($p.at.ToString($fmt)),$($p.channel)`n")
  if ($p.bot) { $bots += $i; $act[$i] = 0; continue }
  $silent = $rng.NextDouble() -lt $channels[$p.channel].silent
  # act = how willing the user is to like photos. Some silent users do nothing at all.
  $act[$i] = if ($silent) { if ($rng.NextDouble() -lt 0.55) { 0 } else { 0.35 } } else { 0.4 + 0.6 * $rng.NextDouble() }
  if (-not $silent) {
    $count = [math]::Max(1, [math]::Round([math]::Exp(0.85 + 0.75 * (Get-Normal))))
    $quality = [math]::Exp(0.35 * (Get-Normal))
    $span = ($end - $p.at).TotalDays
    for ($j = 0; $j -lt $count; $j++) {
      # New users post soon after they join, then less often
      $at = $p.at.AddDays($span * [math]::Pow($rng.NextDouble(), 1.8)).Date.AddHours((Get-Weighted $hours $hourW)).AddSeconds($rng.Next(3600))
      if ($at -le $p.at) { $at = $p.at.AddMinutes(5 + $rng.Next(300)) }
      if ($at -lt $end) { $photos.Add([pscustomobject]@{ at = $at; owner = $i; quality = $quality }) }
    }
  }
}
$photos = @($photos | Sort-Object at)

# use = how often a tag is used, pull = effect on likes. The most used tags are not the ones that get most likes.
$tags = [ordered]@{
  smile = 10, 0.80; love = 9, 0.82; photooftheday = 8.5, 0.78; fun = 7.5, 0.85; style = 6, 0.95; party = 5, 0.95
  food = 6, 1.35; travel = 5.5, 1.45; sunset = 4, 1.40; beach = 3.8, 1.25; fitness = 3.5, 1.15; concert = 2.5, 1.20
  coffee = 3, 1.10; pets = 2.8, 1.50; art = 2.5, 1.05; nature = 4, 1.20; family = 3.5, 1.00; books = 1.5, 0.90
}
$tagNames = @($tags.Keys); $tagUse = [double[]]($tagNames | ForEach-Object { $tags[$_][0] })
$tagCsv = New-Object Text.StringBuilder "tag_id,tag_name`n"
for ($i = 0; $i -lt $tagNames.Count; $i++) { [void]$tagCsv.Append("$($i + 1),$($tagNames[$i])`n") }

$photoCsv = New-Object Text.StringBuilder "photo_id,user_id,created_at`n"
$ptCsv = New-Object Text.StringBuilder "photo_id,tag_id`n"
$likeCsv = New-Object Text.StringBuilder "user_id,photo_id,created_at`n"
$comCsv = New-Object Text.StringBuilder "comment_id,user_id,photo_id,created_at`n"
$comNo = 0; $likeNo = 0; $joinedCount = 0
$botRate = @{}; foreach ($b in $bots) { $botRate[$b] = 0.60 + 0.25 * $rng.NextDouble() }

for ($k = 0; $k -lt $photos.Count; $k++) {
  $ph = $photos[$k]; $id = $k + 1
  while ($joinedCount -lt $n -and $joined[$joinedCount] -lt $ph.at) { $joinedCount++ }
  [void]$photoCsv.Append("$id,$($ph.owner + 1),$($ph.at.ToString($fmt))`n")
  $mine = @{}; $pull = 0.0; $wanted = 1 + $rng.Next(4)
  while ($mine.Count -lt $wanted) {
    $tg = Get-Weighted $tagNames $tagUse
    if (-not $mine.ContainsKey($tg)) { $mine[$tg] = 1; $pull += $tags[$tg][1]; [void]$ptCsv.Append("$id,$([Array]::IndexOf($tagNames, $tg) + 1)`n") }
  }
  $hourPull = if ($ph.at.Hour -ge 18 -and $ph.at.Hour -le 21) { 1.25 } else { 0.95 }
  $expected = 13 * ($pull / $mine.Count) * $hourPull * $ph.quality * [math]::Exp(0.25 * (Get-Normal))
  $target = [math]::Min([math]::Round($expected), [math]::Floor($joinedCount * 0.3))
  $seen = @{ $ph.owner = 1 }; $made = 0; $tries = 0
  while ($made -lt $target -and $tries -lt 600) {
    $tries++; $u = $rng.Next($joinedCount)
    if ($seen.ContainsKey($u) -or $rng.NextDouble() -ge $act[$u]) { continue }
    $seen[$u] = 1; $made++
    $at = $ph.at.AddMinutes(1 - 900 * [math]::Log(1 - $rng.NextDouble()))
    if ($at -ge $end) { continue }
    $likeNo++; [void]$likeCsv.Append("$($u + 1),$id,$($at.ToString($fmt))`n")
    if ($rng.NextDouble() -lt 0.16) { $comNo++; [void]$comCsv.Append("$comNo,$($u + 1),$id,$($at.AddSeconds(20 + $rng.Next(90)).ToString($fmt))`n") }
  }
  foreach ($b in $bots) {
    if ($joined[$b] -lt $ph.at -and $rng.NextDouble() -lt $botRate[$b]) {
      $at = $ph.at.AddSeconds(2 + $rng.Next(60))
      if ($at -lt $end) { $likeNo++; [void]$likeCsv.Append("$($b + 1),$id,$($at.ToString($fmt))`n") }
    }
  }
}

# Monthly ad cost of the two paid channels
$spend = New-Object Text.StringBuilder "month,channel,spend_inr`n"
foreach ($m in 1..12) {
  foreach ($c in 'Paid social ads', 'Influencer') {
    $signups = @($people | Where-Object { $_.channel -eq $c -and $_.at.Month -eq $m }).Count
    $cost = $signups * $channels[$c].cost * (0.9 + 0.2 * $rng.NextDouble())
    [void]$spend.Append(('2025-{0:00},{1},{2}' -f $m, $c, $cost.ToString('0', $inv)) + "`n")
  }
}

$out = Join-Path $Root 'data'
New-Item -ItemType Directory -Force $out | Out-Null
$files = [ordered]@{ users = $users; photos = $photoCsv; likes = $likeCsv; comments = $comCsv; tags = $tagCsv; photo_tags = $ptCsv; ad_spend = $spend }
foreach ($f in $files.Keys) { [IO.File]::WriteAllText((Join-Path $out "$f.csv"), $files[$f].ToString(), $utf8) }
"users $n, photos $($photos.Count), likes $likeNo, comments $comNo"

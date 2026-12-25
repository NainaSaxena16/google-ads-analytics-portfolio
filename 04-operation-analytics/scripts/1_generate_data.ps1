# Creates synthetic data for two cases: a content review team, and a team chat app whose weekly users drop.
# Every person and number is invented. The random seed is fixed, so running it again gives the same files.
# Takes about a minute.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
$rng = New-Object System.Random 5
$utf8 = New-Object Text.UTF8Encoding $false
$fmt = 'yyyy-MM-dd HH:mm:ss'
function Get-Weighted($items, [double[]]$weights) {
  $sum = 0.0; foreach ($w in $weights) { $sum += $w }
  $x = $rng.NextDouble() * $sum
  for ($i = 0; $i -lt $weights.Length; $i++) { $x -= $weights[$i]; if ($x -le 0) { return $items[$i] } }
  $items[$items.Count - 1]
}
function Get-Normal { [math]::Sqrt(-2 * [math]::Log(1 - $rng.NextDouble())) * [math]::Cos(2 * [math]::PI * $rng.NextDouble()) }

# ---------- Case 1: content review jobs in November 2025 ----------
# share = share of jobs, sec = usual seconds per job, skip = chance that the reviewer skips the job
$langs = [ordered]@{
  English = @{ share = 34; sec = 38; skip = 0.05 }
  Hindi   = @{ share = 22; sec = 41; skip = 0.06 }
  Arabic  = @{ share = 15; sec = 44; skip = 0.07 }
  Spanish = @{ share = 11; sec = 40; skip = 0.06 }
  French  = @{ share = 10; sec = 42; skip = 0.06 }
  Persian = @{ share = 8;  sec = 71; skip = 0.21 }
}
$lNames = @($langs.Keys); $lShare = [double[]]($lNames | ForEach-Object { $langs[$_].share })
$orgs = 'A', 'B', 'C', 'D'
$job = 1000
$jobs = New-Object Text.StringBuilder "ds,job_id,actor_id,event,language,time_spent,org`n"
for ($d = [datetime]'2025-11-01'; $d -lt [datetime]'2025-12-01'; $d = $d.AddDays(1)) {
  $weekend = $d.DayOfWeek -in 'Saturday', 'Sunday'
  $count = [math]::Round($(if ($weekend) { 110 } else { 240 }) * (0.92 + 0.16 * $rng.NextDouble()))
  for ($i = 0; $i -lt $count; $i++) {
    $job++
    $l = Get-Weighted $lNames $lShare
    $sec = $langs[$l].sec * [math]::Exp(0.4 * (Get-Normal))
    # From 17 November a new guideline makes Arabic reviews slower
    if ($l -eq 'Arabic' -and $d -ge [datetime]'2025-11-17') { $sec *= 2.4 }
    $x = $rng.NextDouble()
    $event = if ($x -lt $langs[$l].skip) { 'skip' } elseif ($x -lt $langs[$l].skip + 0.12) { 'transfer' } else { 'decision' }
    $row = "$($d.ToString('yyyy-MM-dd')),$job,$(1001 + $rng.Next(40)),$event,$l,$([math]::Max(4, [math]::Round($sec))),$($orgs[$rng.Next(4)])`n"
    [void]$jobs.Append($row)
    # On 12 November a sync ran twice and saved some rows again
    if ($d -eq [datetime]'2025-11-12' -and $rng.NextDouble() -lt 0.18) { [void]$jobs.Append($row) }
  }
}

# ---------- Case 2: a team chat app, 17 weeks from Monday 7 July to Sunday 2 November 2025 ----------
$first = [datetime]'2025-07-07'; $weeks = 17
$release = 13          # week 13 starts on 6 October: a new version of the Android app goes out
$devices = 'Android phone', 'iPhone', 'Windows laptop', 'MacBook', 'Tablet'
$devW = [double[]](31, 20, 27, 14, 8)
$countries = 'India', 'United States', 'United Kingdom', 'Germany', 'Brazil', 'Japan'
$cW = [double[]](30, 26, 13, 11, 11, 9)
$names = 'view_feed', 'send_message', 'like_message', 'search'
$nW = [double[]](45, 25, 22, 8)

$users = New-Object Text.StringBuilder "user_id,created_at,country,main_device`n"
$events = New-Object Text.StringBuilder "event_id,user_id,occurred_at,event_name,device`n"
$emails = New-Object Text.StringBuilder "email_id,user_id,occurred_at,action`n"
$people = @()
for ($i = 0; $i -lt 1700; $i++) { $people += $first.AddDays(-1 - $rng.Next(180)).AddSeconds($rng.Next(86400)) }
for ($i = 0; $i -lt 1300; $i++) { $people += $first.AddSeconds([math]::Floor($rng.NextDouble() * $weeks * 7 * 86400)) }
$people = @($people | Sort-Object)
$eventNo = 0; $mail = 0
for ($u = 0; $u -lt $people.Count; $u++) {
  $id = $u + 1; $joined = $people[$u]
  $dev = Get-Weighted $devices $devW
  $second = Get-Weighted $devices $devW
  $keen = 0.75 + 0.5 * $rng.NextDouble()
  [void]$users.Append("$id,$($joined.ToString($fmt)),$(Get-Weighted $countries $cW),$dev`n")
  for ($w = 0; $w -lt $weeks; $w++) {
    $monday = $first.AddDays(7 * $w)
    if ($joined -ge $monday.AddDays(7)) { continue }
    $age = [math]::Max(0, [math]::Floor(($monday - $joined).TotalDays / 7) + 1)      # weeks since signup
    $chance = if ($age -eq 0) { 1 } else { $keen * (0.40 + 0.38 * [math]::Exp(-$age / 4.5)) }
    $broken = $w -ge $release -and $dev -eq 'Android phone'
    if ($broken -and $age -gt 0) { $chance *= 0.48 }

    # Weekly digest e-mail on Monday to everyone who had an account by then
    $clicked = $false
    if ($joined -lt $monday) {
      $sent = $monday.AddHours(8).AddSeconds($rng.Next(1800))
      $mail++; [void]$emails.Append("$mail,$id,$($sent.ToString($fmt)),sent`n")
      if ($rng.NextDouble() -lt 0.34) {
        $opened = $sent.AddMinutes(5 + $rng.Next(2000)); [void]$emails.Append("$mail,$id,$($opened.ToString($fmt)),open`n")
        # The link in the e-mail opens the app. In the new Android version it fails for most people.
        if ($rng.NextDouble() -lt $(if ($broken) { 0.09 } else { 0.38 })) { $clicked = $true; [void]$emails.Append("$mail,$id,$($opened.AddSeconds(10 + $rng.Next(200)).ToString($fmt)),click`n") }
      }
    }
    if (-not $clicked -and $rng.NextDouble() -ge $chance) { continue }
    $activeDays = 1 + $rng.Next(3)
    for ($a = 0; $a -lt $activeDays; $a++) {
      $at = $monday.AddDays($rng.Next(7)).AddHours(8 + $rng.Next(12)).AddSeconds($rng.Next(3600))
      if ($at -le $joined) { $at = $joined.AddMinutes(1) }
      $use = if ($rng.NextDouble() -lt 0.86) { $dev } else { $second }
      $eventNo++; [void]$events.Append("$eventNo,$id,$($at.ToString($fmt)),login,$use`n")
      $more = 1 + $rng.Next(4)
      for ($e = 0; $e -lt $more; $e++) {
        $at = $at.AddSeconds(15 + $rng.Next(240))
        $eventNo++; [void]$events.Append("$eventNo,$id,$($at.ToString($fmt)),$(Get-Weighted $names $nW),$use`n")
      }
    }
  }
}

$out = Join-Path $Root 'data'
New-Item -ItemType Directory -Force $out | Out-Null
$files = [ordered]@{ job_data = $jobs; users = $users; events = $events; email_events = $emails }
foreach ($f in $files.Keys) { [IO.File]::WriteAllText((Join-Path $out "$f.csv"), $files[$f].ToString(), $utf8) }
"jobs up to $job, users $($people.Count), events $eventNo, e-mails $mail"

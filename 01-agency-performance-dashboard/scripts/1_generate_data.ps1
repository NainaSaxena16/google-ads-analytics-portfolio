# Creates the synthetic campaigns, weekly adoption and weekly performance. Every name and number is invented.
# The random seed is fixed, so running it again gives the same files.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
$rng = New-Object System.Random 11
$inv = [Globalization.CultureInfo]::InvariantCulture
function Get-Rand([double]$lo, [double]$hi) { $lo + ($hi - $lo) * $rng.NextDouble() }
$dataDir = Join-Path $Root 'data'
$practices = Import-Csv (Join-Path $dataDir 'practices.csv')

# start = chance a practice is already in place, speed = weekly chance of adopting a missing one
$agencies = [ordered]@{
  'Agency A' = @{ start = 0.55; speed = 0.035 }
  'Agency B' = @{ start = 0.40; speed = 0.050 }
  'Agency C' = @{ start = 0.48; speed = 0.040 }
  'Agency D' = @{ start = 0.58; speed = 0.012 }
}
# shift = how widely adopted the product is, size = share of spend, aov = value per conversion (INR)
$products = [ordered]@{
  'Search'          = @{ shift = 0.12;  size = 1.00; roas = 5.2; cpc = 18; ctr = 0.062; aov = 1500 }
  'AI Max'          = @{ shift = -0.16; size = 0.35; roas = 4.8; cpc = 16; ctr = 0.055; aov = 1450 }
  'Demand Gen'      = @{ shift = -0.08; size = 0.45; roas = 2.9; cpc = 7;  ctr = 0.011; aov = 1100 }
  'Performance Max' = @{ shift = 0.05;  size = 0.90; roas = 4.9; cpc = 12; ctr = 0.018; aov = 1350 }
  'App'             = @{ shift = -0.02; size = 0.40; roas = 3.1; cpc = 6;  ctr = 0.014; aov = 420 }
  'CMN'             = @{ shift = -0.12; size = 0.30; roas = 4.1; cpc = 10; ctr = 0.009; aov = 900 }
}
$dropChance = 0.005          # sometimes a practice is switched off again
$firstSnapshot = [datetime]'2026-09-27'
$snapshots = 12              # last one is 2026-12-13
# Demand by week: rises to Diwali (8 Nov 2026), then settles
$season = 1.00, 1.04, 1.10, 1.18, 1.28, 1.40, 1.52, 1.10, 1.02, 1.08, 1.04, 1.02

$camp = New-Object Collections.Generic.List[string]
$status = New-Object Collections.Generic.List[string]
$perf = New-Object Collections.Generic.List[string]
$camp.Add('campaign_id,agency,division,account,product,weekly_spend')
$status.Add('snapshot_date,campaign_id,practice_id,adopted')
$perf.Add('snapshot_date,campaign_id,spend,impressions,clicks,conversions,conversion_value')

$campNo = 0; $accNo = 0; $isOn = @{}; $last = @{}
foreach ($agency in $agencies.Keys) {
  $a = $agencies[$agency]
  foreach ($d in 1..3) {
    $division = "$($agency.Substring(7))$d"
    $divShift = Get-Rand -0.12 0.12
    foreach ($x in 1..2) {
      $accNo++
      $account = 'Account {0:00}' -f $accNo
      $accSpend = [math]::Exp((Get-Rand ([math]::Log(200000)) ([math]::Log(1000000))))
      foreach ($product in $products.Keys) {
        $p = $products[$product]
        $campNo++
        $id = 'C{0:000}' -f $campNo
        $spend = $accSpend * $p.size * (Get-Rand 0.6 1.4)
        $camp.Add("$id,$agency,Division $division,$account,$product,$($spend.ToString('0', $inv))")
        $score = New-Object 'double[]' $snapshots
        foreach ($pr in $practices | Where-Object { $_.product -eq $product }) {
          $on = $rng.NextDouble() -lt ($a.start + $divShift + $p.shift)
          for ($w = 0; $w -lt $snapshots; $w++) {
            if ($w -gt 0) {
              if ($on) { if ($rng.NextDouble() -lt $dropChance) { $on = $false } }
              elseif ($rng.NextDouble() -lt $a.speed) { $on = $true }
            }
            if ($on) { $score[$w] += [double]$pr.weight }
            $isOn["$id|$($pr.practice_id)"] = $on   # the last week stays
            $status.Add(('{0:yyyy-MM-dd},{1},{2},{3}' -f $firstSnapshot.AddDays(7 * $w), $id, $pr.practice_id, [int]$on))
          }
        }
        $baseRoas = $p.roas * (Get-Rand 0.75 1.25)
        for ($w = 0; $w -lt $snapshots; $w++) {
          $s = $spend * $season[$w] * (Get-Rand 0.94 1.06)
          $clicks = [math]::Round($s / ($p.cpc * (Get-Rand 0.92 1.08)))
          $impr = [math]::Round($clicks / ($p.ctr * (Get-Rand 0.94 1.06)))
          # Assumption built into the data: a full score gives about 1.6x the ROAS of a zero score
          $value = $s * $baseRoas * (0.75 + 0.45 * $score[$w] / 100) * (Get-Rand 0.93 1.07)
          $conv = [math]::Round($value / $p.aov)
          $last[$id] = @{ product = $product; spend = $s; clicks = $clicks; conv = $conv }
          $perf.Add(('{0:yyyy-MM-dd},{1},{2},{3},{4},{5},{6}' -f $firstSnapshot.AddDays(7 * $w), $id, $s.ToString('0', $inv), $impr, $clicks, $conv, $value.ToString('0', $inv)))
        }
      }
    }
  }
}

# Facts that only make sense for one product, for the last week. A second random generator keeps the files above unchanged.
# Each fact follows the practices: for example, a campaign without "All asset types filled" has no video or too few images.
$rng = New-Object System.Random 23
$searchLost = @{}; $detail = New-Object Collections.Generic.List[string]
$detail.Add('campaign_id,metric,value')
function Add-Fact($id, $metric, [double]$value, $digits = 1) { $detail.Add("$id,$metric,$([math]::Round($value, $digits).ToString($inv))") }
foreach ($id in $last.Keys | Sort-Object) {
  $c = $last[$id]; $has = { param($k) $isOn["$id|$k"] }
  switch ($c.product) {
    'Search' {
      $lost = Get-Rand 2 24; $searchLost[$id] = [math]::Round($lost, 1)
      Add-Fact $id 'lost_budget_pct' $lost
      Add-Fact $id 'lost_rank_pct' $(if (& $has 'S3') { Get-Rand 8 20 } else { Get-Rand 22 38 })
    }
    'AI Max' {
      $match = & $has 'X1'
      Add-Fact $id 'new_search_pct' $(if ($match) { Get-Rand 13 31 } else { 0 })
      Add-Fact $id 'off_topic_pct' $(if (-not $match) { 0 } elseif (& $has 'X4') { Get-Rand 2 8 } else { Get-Rand 10 23 })
    }
    'Performance Max' {
      $full = & $has 'P1'; $noVideo = -not $full -and $rng.NextDouble() -lt 0.75; $noImages = -not $full -and (-not $noVideo -or $rng.NextDouble() -lt 0.25)
      Add-Fact $id 'has_video' ([int](-not $noVideo)); Add-Fact $id 'has_images' ([int](-not $noImages))
      $yt = [math]::Round($(if ($noVideo) { Get-Rand 2 6 } else { Get-Rand 11 21 }), 1); $dis = [math]::Round($(if ($noImages) { Get-Rand 4 8 } else { Get-Rand 9 17 }), 1); $oth = [math]::Round((Get-Rand 4 9), 1)
      Add-Fact $id 'ch_search' (100 - $yt - $dis - $oth); Add-Fact $id 'ch_youtube' $yt; Add-Fact $id 'ch_display' $dis; Add-Fact $id 'ch_other' $oth
    }
    'Demand Gen' {   # the same money can be split over few or many campaigns
      $day = $c.conv / 7
      $n = if (& $has 'D3') { [math]::Max(1, [math]::Floor($day / (Get-Rand 11 18))) } else { [math]::Max(2, [math]::Ceiling($day / (Get-Rand 3 8.5))) }
      Add-Fact $id 'split_into' $n 0
    }
    'App' { Add-Fact $id 'installs' ($c.conv / $(if (& $has 'A2') { Get-Rand 0.24 0.42 } else { Get-Rand 0.11 0.19 })) 0 }
    'CMN' {
      $total = [math]::Round((Get-Rand 120 900)); $full = & $has 'C4'
      Add-Fact $id 'products_total' $total 0
      Add-Fact $id 'products_no_detail' ($total * $(if ($full) { Get-Rand 0.01 0.05 } else { Get-Rand 0.12 0.3 })) 0
      Add-Fact $id 'products_no_stock' ($total * (Get-Rand 0.02 0.08)) 0
    }
  }
}

# Weekly budget, and the share of demand missed because the budget ended. A third random generator, so nothing above changes.
# Some campaigns run out of budget, some do not spend it all, and the rest are about right.
$rng = New-Object System.Random 37
$budget = New-Object Collections.Generic.List[string]
$budget.Add('snapshot_date,campaign_id,budget,lost_budget_pct')
$spendRows = $perf | Select-Object -Skip 1 | ForEach-Object { $x = $_.Split(','); [pscustomobject]@{ date = $x[0]; id = $x[1]; spend = [double]$x[2] } }
foreach ($g in $spendRows | Group-Object id) {
  $kind = $rng.NextDouble(); $short = Get-Rand 11 22; $spare = Get-Rand 0.12 0.30; $w = 0
  foreach ($row in $g.Group | Sort-Object date) {
    $left = 0; $miss = Get-Rand 0 4
    if ($searchLost.ContainsKey($g.Name)) { $miss = if ($w -eq $snapshots - 1) { $searchLost[$g.Name] } else { $searchLost[$g.Name] * [math]::Sqrt($season[$w]) * (Get-Rand 0.85 1.15) } }
    elseif ($kind -lt 0.35) { $miss = $short * [math]::Sqrt($season[$w]) * (Get-Rand 0.85 1.15) }
    elseif ($kind -lt 0.65) { $miss = 0; $left = [math]::Max(0.0, $spare * (Get-Rand 0.8 1.2) - ($season[$w] - 1) * 0.3) }
    $budget.Add("$($row.date),$($g.Name),$(($row.spend / (1 - $left)).ToString('0', $inv)),$([math]::Round($miss, 1).ToString($inv))"); $w++
  }
}
# Customer IDs start with 000, so nobody can take them for real ones
$accounts = @('account,cid') + (1..$accNo | ForEach-Object { 'Account {0:00},000-555-01{0:00}' -f $_ })

$utf8 = New-Object Text.UTF8Encoding $false
[IO.File]::WriteAllLines((Join-Path $dataDir 'weekly_budget.csv'), $budget, $utf8)
[IO.File]::WriteAllLines((Join-Path $dataDir 'accounts.csv'), [string[]]$accounts, $utf8)
[IO.File]::WriteAllLines((Join-Path $dataDir 'campaigns.csv'), $camp, $utf8)
[IO.File]::WriteAllLines((Join-Path $dataDir 'weekly_status.csv'), $status, $utf8)
[IO.File]::WriteAllLines((Join-Path $dataDir 'weekly_performance.csv'), $perf, $utf8)
[IO.File]::WriteAllLines((Join-Path $dataDir 'product_details.csv'), $detail, $utf8)
"campaigns: $($camp.Count - 1), status rows: $($status.Count - 1), performance rows: $($perf.Count - 1)"

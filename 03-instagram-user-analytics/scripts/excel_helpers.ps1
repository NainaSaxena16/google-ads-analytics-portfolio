# Small helpers for building a workbook with the installed Excel.
$blue = 0xD6782A; $orange = 0x2C6FE0; $grey = 0xB9B3AE; $ink = 0x33261F; $soft = 0xFAF6F2; $line = 0xDDD8D3   # colours as BGR

function Add-Sheet($wb, [string]$name) {
  $ws = $wb.Worksheets.Add([Type]::Missing, $wb.Worksheets.Item($wb.Worksheets.Count))
  $ws.Name = $name; $ws.Cells.Font.Name = 'Arial'; $ws.Cells.Font.Size = 10
  $ws
}

# Writes a CSV file to a sheet as an Excel table. Text columns are named; dates are named; everything else is a number.
function Add-DataTable($wb, [string]$sheet, [string]$path, [string]$table, [string[]]$text, [string[]]$dates) {
  $ws = Add-Sheet $wb $sheet
  $lines = [IO.File]::ReadAllLines($path)
  $head = $lines[0].Split(','); $c = $head.Length; $r = $lines.Length
  $a = New-Object 'object[,]' $r, $c
  for ($j = 0; $j -lt $c; $j++) { $a[0, $j] = $head[$j] }
  $inv = [Globalization.CultureInfo]::InvariantCulture
  for ($i = 1; $i -lt $r; $i++) {
    $v = $lines[$i].Split(',')
    for ($j = 0; $j -lt $c; $j++) {
      if ($v[$j] -eq '') { continue }
      $a[$i, $j] = if ($dates -contains $head[$j]) { [datetime]::ParseExact($v[$j], 'yyyy-MM-dd', $inv).ToOADate() }
        elseif ($text -contains $head[$j]) { $v[$j] } else { [double]::Parse($v[$j], $inv) }
    }
  }
  $rng = $ws.Range($ws.Cells.Item(1, 1), $ws.Cells.Item($r, $c)); $rng.Value2 = $a
  $lo = $ws.ListObjects.Add(1, $rng, $null, 1); $lo.Name = $table; $lo.TableStyle = 'TableStyleLight1'
  for ($j = 0; $j -lt $c; $j++) { if ($dates -contains $head[$j]) { $lo.ListColumns.Item($j + 1).DataBodyRange.NumberFormat = 'yyyy-mm-dd' } }
  $ws.Columns.ColumnWidth = 16
  $lo
}

function Add-TableColumn($lo, [string]$name, [string]$formula, [string]$format) {
  $col = $lo.ListColumns.Add(); $col.Name = $name
  $col.DataBodyRange.Formula2 = $formula
  if ($format) { $col.DataBodyRange.NumberFormat = $format }
}

function Set-Title($ws, [string]$title, [string]$sub) {
  $ws.Range('B2').Value2 = $title; $ws.Range('B2').Font.Size = 18; $ws.Range('B2').Font.Bold = $true; $ws.Range('B2').Font.Color = $ink
  $ws.Range('B3').Value2 = $sub; $ws.Range('B3').Font.Color = 0x6E6660
}

# A block with a heading, column names, first-column labels and one formula per column. {r} is the row number.
function Add-Block($ws, [int]$row, [int]$col, [string]$title, [string[]]$heads, $labels, [string[]]$formulas, [string[]]$formats) {
  $t = $ws.Cells.Item($row, $col); $t.Value2 = $title; $t.Font.Bold = $true; $t.Font.Size = 12; $t.Font.Color = $ink
  for ($j = 0; $j -lt $heads.Length; $j++) { $ws.Cells.Item($row + 1, $col + $j).Value2 = $heads[$j] }
  $h = $ws.Range($ws.Cells.Item($row + 1, $col), $ws.Cells.Item($row + 1, $col + $heads.Length - 1))
  $h.Font.Bold = $true; $h.Interior.Color = $soft; $h.WrapText = $true; $h.VerticalAlignment = -4107; $h.Borders.Item(9).Color = $line
  $r = $row + 2
  foreach ($l in $labels) {
    $cell = $ws.Cells.Item($r, $col)
    if ($l -is [datetime]) { $cell.Value2 = $l.ToOADate(); $cell.NumberFormat = $formats[0]; $cell.HorizontalAlignment = -4131 } else { $cell.Value2 = $l }
    for ($j = 0; $j -lt $formulas.Length; $j++) {
      if (-not $formulas[$j]) { continue }
      $cell = $ws.Cells.Item($r, $col + 1 + $j); $cell.Formula2 = $formulas[$j].Replace('{r}', "$r"); $cell.NumberFormat = $formats[$j + 1]
    }
    $r++
  }
  $ws.Range($ws.Cells.Item($row + 1, $col + 1), $ws.Cells.Item($r - 1, $col + $heads.Length - 1)).HorizontalAlignment = -4152
}

function Add-Kpi($ws, [string]$cell, [string]$label, [string]$formula, [string]$format) {
  $c = $ws.Range($cell); $c.Value2 = $label; $c.Font.Color = 0x6E6660; $c.Font.Size = 9; $c.WrapText = $true; $c.VerticalAlignment = -4107
  $v = $c.Offset(1, 0); $v.Formula2 = $formula; $v.NumberFormat = $format; $v.Font.Size = 20; $v.Font.Bold = $true; $v.Font.Color = $ink
  $v.HorizontalAlignment = -4131
  $ws.Range($c, $v).Interior.Color = $soft
}

# type: 51 column, 57 bar, 4 line. Box is left, top, width, height in points. Series: name, labels range, values range, colour
function Add-ChartBox($ws, [int]$type, [double[]]$box, [string]$title, $series, [string]$format, [bool]$labels, [string]$axisTitle) {
  $ch = $ws.ChartObjects().Add($box[0], $box[1], $box[2], $box[3]).Chart
  $ch.ChartType = $type
  while ($ch.SeriesCollection().Count -gt 0) { [void]$ch.SeriesCollection(1).Delete() }
  foreach ($s in $series) {
    $x = $ch.SeriesCollection().NewSeries(); $x.Name = $s[0]; $x.XValues = $s[1]; $x.Values = $s[2]
    if ($type -eq 4) { $x.Format.Line.ForeColor.RGB = $s[3]; $x.Format.Line.Weight = 2; $x.MarkerStyle = -4142 } else { $x.Format.Fill.ForeColor.RGB = $s[3] }
    if ($labels) { $x.HasDataLabels = $true; $x.DataLabels().NumberFormat = $format; $x.DataLabels().Font.Size = 9; $x.DataLabels().Font.Color = $ink }
  }
  $ch.HasTitle = $true; $ch.ChartTitle.Text = $title; $ch.ChartTitle.Font.Size = 11; $ch.ChartTitle.Font.Bold = $true; $ch.ChartTitle.Font.Color = $ink
  $ch.ChartTitle.Left = 4
  $ch.HasLegend = @($series).Count -gt 1; if ($ch.HasLegend) { $ch.Legend.Position = -4160; $ch.Legend.Font.Size = 9 }
  $val = $ch.Axes(2); $val.TickLabels.NumberFormat = $format; $val.TickLabels.Font.Size = 9; $val.MajorGridlines.Format.Line.ForeColor.RGB = 0xECE8E4
  $cat = $ch.Axes(1); $cat.TickLabels.Font.Size = 9; $cat.Format.Line.ForeColor.RGB = $grey
  if ($type -ne 4) { $ch.ChartGroups(1).GapWidth = 60; $val.MinimumScale = 0 }
  if ($type -eq 57) { $cat.ReversePlotOrder = $true }
  if ($labels) { $val.HasMajorGridlines = $false; $ch.HasAxis(2) = $false }
  elseif ($axisTitle) { $val.HasTitle = $true; $val.AxisTitle.Text = $axisTitle; $val.AxisTitle.Font.Size = 9; $val.AxisTitle.Font.Bold = $false }
  $ch.ChartArea.Format.Line.ForeColor.RGB = $line
  $ch
}

function Find-FormulaErrors($wb) {
  foreach ($ws in $wb.Worksheets) {
    try { $e = $ws.UsedRange.SpecialCells(-4123, 16) } catch { continue }
    "ERROR in $($ws.Name): $($e.Address($false, $false))"
  }
}

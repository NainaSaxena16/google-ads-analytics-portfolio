# Small helpers that write a Power BI project (.pbip): the data model as TMDL text and the report pages as JSON.
$utf8 = New-Object Text.UTF8Encoding $false
$blue = '#2A78D6'; $orange = '#E06F2C'; $grey = '#AEB3B9'; $ink = '#1F2633'; $schema = 'https://developer.microsoft.com/json-schemas/fabric/item'

function Write-TextFile([string]$path, [string]$text) {
  New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null
  [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8)
}
function Write-JsonFile([string]$path, $value) { Write-TextFile $path (ConvertTo-Json $value -Depth 40) }

# ---------- Data model ----------
# The CSV file is stored inside the query, so the report opens and refreshes on any computer without a folder path.
function Get-EmbeddedCsv([string]$path) {
  $bytes = [IO.File]::ReadAllBytes($path); $ms = New-Object IO.MemoryStream
  $z = New-Object IO.Compression.DeflateStream $ms, ([IO.Compression.CompressionMode]::Compress)
  $z.Write($bytes, 0, $bytes.Length); $z.Close()
  $b64 = [Convert]::ToBase64String($ms.ToArray())
  'Table.PromoteHeaders(Csv.Document(Binary.Decompress(Binary.FromText("' + $b64 + '", BinaryEncoding.Base64), Compression.Deflate), [Delimiter = ",", Encoding = 65001]))'
}

# columns: name = type (int64, string, dateTime), or name = @{ type; format; sortBy; dax }
# measures: name = @(DAX, format)
function New-Table([string]$name, $columns, $measures, [string]$source) {
  $mTypes = @{ int64 = 'Int64.Type'; string = 'type text'; dateTime = 'type date' }
  $t = New-Object Text.StringBuilder "table $name`n"
  foreach ($m in $measures.Keys) { [void]$t.Append("`n`tmeasure '$m' = $($measures[$m][0])`n`t`tformatString: $($measures[$m][1])`n") }
  $types = @()
  foreach ($c in $columns.Keys) {
    $d = $columns[$c]; if ($d -is [string]) { $d = @{ type = $d } }
    if ($d.dax) { [void]$t.Append("`n`tcolumn $c = $($d.dax)`n") } else { [void]$t.Append("`n`tcolumn $c`n"); $types += "{`"$c`", $($mTypes[$d.type])}" }
    [void]$t.Append("`t`tdataType: $($d.type)`n")
    if ($d.type -eq 'dateTime' -or $d.format) { [void]$t.Append("`t`tformatString: $(if ($d.format) { $d.format } else { 'd mmm yyyy' })`n") }
    [void]$t.Append("`t`tsummarizeBy: none`n")
    if (-not $d.dax) { [void]$t.Append("`t`tsourceColumn: $c`n") }
    if ($d.sortBy) { [void]$t.Append("`t`tsortByColumn: $($d.sortBy)`n") }
  }
  [void]$t.Append("`n`tpartition $name = m`n`t`tmode: import`n`t`tsource =`n`t`t`t`tlet`n`t`t`t`t    Source = $source,`n`t`t`t`t    Typed = Table.TransformColumnTypes(Source, {$($types -join ', ')}, `"en-US`")`n`t`t`t`tin`n`t`t`t`t    Typed`n")
  $t.ToString()
}

function Write-Model([string]$dir, $tables, $relationships) {
  Write-JsonFile "$dir\definition.pbism" ([ordered]@{ '$schema' = "$schema/semanticModel/definitionProperties/1.0.0/schema.json"; version = '4.2'; settings = @{} })
  Write-TextFile "$dir\definition\database.tmdl" "database`n`tcompatibilityLevel: 1600`n"
  $refs = ($tables.Keys | ForEach-Object { "ref table $_" }) -join "`n"
  Write-TextFile "$dir\definition\model.tmdl" "model Model`n`tculture: en-US`n`tdefaultPowerBIDataSourceVersion: powerBI_V3`n`tsourceQueryCulture: en-US`n`n`tannotation __PBI_TimeIntelligenceEnabled = 0`n`n$refs`n"
  foreach ($k in $tables.Keys) { Write-TextFile "$dir\definition\tables\$k.tmdl" $tables[$k] }
  $n = 0
  $r = foreach ($x in $relationships) { $n++; "relationship link_$n`n`tfromColumn: $($x[0])`n`ttoColumn: $($x[1])`n" }
  Write-TextFile "$dir\definition\relationships.tmdl" ($r -join "`n")
}

# ---------- Report pages ----------
function Get-Lit($v) {
  $s = if ($v -is [bool]) { "$v".ToLower() } elseif ($v -is [string]) { "'" + $v.Replace("'", "''") + "'" } else { "$($v)D" }
  @{ expr = @{ Literal = @{ Value = $s } } }
}
function Get-Fill([string]$hex) { @{ solid = @{ color = (Get-Lit $hex) } } }
function Get-Props($h) { $o = @{}; foreach ($k in $h.Keys) { $v = $h[$k]; $o[$k] = if ($v -is [string] -and $v -like '#*') { Get-Fill $v } elseif ($v -is [hashtable]) { $v } else { Get-Lit $v } }; $o }

# 'Users.channel' is a column. 'Users.[Posted %]' is a measure.
function Get-Field([string]$ref) {
  $t, $p = $ref.Split('.', 2); $kind = 'Column'
  if ($p.StartsWith('[')) { $kind = 'Measure'; $p = $p.Trim('[', ']') }
  @{ field = @{ $kind = @{ Expression = @{ SourceRef = @{ Entity = $t } }; Property = $p } }; queryRef = "$t.$p"; nativeQueryRef = $p }
}

function New-Visual([string]$type, [int[]]$box, [string]$title, $roles, $objects, $sort, $colors) {
  $state = [ordered]@{}
  foreach ($k in $roles.Keys) {
    $state[$k] = @{ projections = @(foreach ($r in @($roles[$k])) { $f = Get-Field $r; if ($k -in 'Category', 'Rows', 'Columns') { $f.active = $true }; $f }) }
  }
  $q = [ordered]@{ queryState = $state }
  if ($sort) { $q.sortDefinition = @{ sort = @(@{ field = (Get-Field $sort[0]).field; direction = $sort[1] }) } }
  $o = [ordered]@{}
  foreach ($k in $objects.Keys) { $o[$k] = @(@{ properties = (Get-Props $objects[$k]) }) }
  if ($colors -and $colors.Count -eq 1 -and $type -ne 'lineChart') { $o.dataPoint = @(@{ properties = @{ fill = (Get-Fill @($colors.Values)[0]) } }) }
  elseif ($colors) { $o.dataPoint = @(foreach ($c in $colors.Keys) { @{ properties = @{ fill = (Get-Fill $colors[$c]) }; selector = @{ metadata = (Get-Field $c).queryRef } } }) }
  $vco = @{
    title      = @(@{ properties = (Get-Props @{ show = [bool]$title; text = $title; fontSize = 11; bold = $true; fontColor = $ink }) })
    background = @(@{ properties = (Get-Props @{ show = $true; color = '#FFFFFF'; transparency = 0 }) })
    border     = @(@{ properties = (Get-Props @{ show = $true; color = '#D3D8DD'; radius = 4 }) })
  }
  @{ box = $box; visual = [ordered]@{ visualType = $type; query = $q; objects = $o; visualContainerObjects = $vco; drillFilterOtherVisuals = $true } }
}
function New-Card([int[]]$box, [string]$measure) {
  New-Visual 'card' $box '' @{ Values = $measure } @{ labels = @{ fontSize = 22; color = $ink; labelDisplayUnits = 1 }; categoryLabels = @{ show = $true; fontSize = 9; color = '#5F666E' } } $null $null
}
function New-Slicer([int[]]$box, [string]$field, [string]$title) {
  New-Visual 'slicer' $box $title @{ Values = $field } @{ data = @{ mode = 'Dropdown' }; header = @{ show = $false } } $null $null
}
function New-Heading([int[]]$box, [string]$title, [string]$sub) {
  $runs = @(
    @{ textRuns = @(@{ value = $title; textStyle = @{ fontSize = '18pt'; fontWeight = 'bold'; color = $ink } }) }
    @{ textRuns = @(@{ value = $sub; textStyle = @{ fontSize = '10pt'; color = '#5F666E' } }) })
  @{ box = $box; visual = [ordered]@{ visualType = 'textbox'; objects = @{ general = @(@{ properties = @{ paragraphs = $runs } }) }; drillFilterOtherVisuals = $true } }
}

function Write-Report([string]$dir, [string]$modelName, $pages) {
  Write-JsonFile "$dir\definition.pbir" ([ordered]@{ '$schema' = "$schema/report/definitionProperties/2.0.0/schema.json"; version = '4.0'; datasetReference = @{ byPath = @{ path = "../$modelName.SemanticModel" } } })
  Write-JsonFile "$dir\definition\version.json" ([ordered]@{ '$schema' = "$schema/report/definition/versionMetadata/1.0.0/schema.json"; version = '2.0.0' })
  Write-JsonFile "$dir\definition\report.json" ([ordered]@{ '$schema' = "$schema/report/definition/report/1.0.0/schema.json"; themeCollection = @{}; layoutOptimization = 'None' })
  $ids = @(); $p = 0
  foreach ($name in $pages.Keys) {
    $p++; $id = "page$p"; $ids += $id
    $back = @(@{ properties = (Get-Props @{ color = '#F4F6F9'; transparency = 0 }) })
    Write-JsonFile "$dir\definition\pages\$id\page.json" ([ordered]@{ '$schema' = "$schema/report/definition/page/1.0.0/schema.json"; name = $id; displayName = $name; displayOption = 'FitToPage'; height = 720; width = 1280; objects = @{ background = $back } })
    $v = 0
    foreach ($x in $pages[$name]) {
      $v++; $vid = "{0}visual{1:00}" -f $id, $v; $b = $x.box
      $pos = [ordered]@{ x = $b[0]; y = $b[1]; z = $v * 1000; width = $b[2]; height = $b[3]; tabOrder = $v * 1000 }
      Write-JsonFile "$dir\definition\pages\$id\visuals\$vid\visual.json" ([ordered]@{ '$schema' = "$schema/report/definition/visualContainer/1.0.0/schema.json"; name = $vid; position = $pos; visual = $x.visual })
    }
  }
  Write-JsonFile "$dir\definition\pages\pages.json" ([ordered]@{ '$schema' = "$schema/report/definition/pagesMetadata/1.0.0/schema.json"; pageOrder = $ids; activePageName = $ids[0] })
}

function Write-Project([string]$dir, [string]$name, $tables, $relationships, $pages) {
  foreach ($old in "$dir\$name.Report\definition", "$dir\$name.SemanticModel\definition") { if (Test-Path $old) { Remove-Item $old -Recurse } }
  Write-Model "$dir\$name.SemanticModel" $tables $relationships
  Write-Report "$dir\$name.Report" $name $pages
  Write-JsonFile "$dir\$name.pbip" ([ordered]@{ version = '1.0'; artifacts = @(@{ report = @{ path = "$name.Report" } }); settings = @{ enableAutoRecovery = $true } })
  "wrote power-bi\$name.pbip"
}

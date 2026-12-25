# Writes the example results (PDF and Excel) and the sample files to try. Run 1_build_tool.ps1 first.
# The tool runs in the browser, so this opens index.html in Microsoft Edge without a window and saves what it makes.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge was not found.' }
$utf8 = New-Object Text.UTF8Encoding $false
$temp = Join-Path $env:TEMP "example-files-$PID"
New-Item -ItemType Directory -Force $temp, (Join-Path $Root 'example-results') | Out-Null
$page = ([uri](Join-Path $Root 'index.html')).AbsoluteUri
foreach ($p in @{ hash = 'sample-pdf'; name = 'all-accounts' }, @{ hash = 'report'; name = 'one-account' }, @{ hash = 'example0'; name = 'problem-report' }, @{ hash = 'sample-experiments'; name = 'experiment' }) {
  Start-Process $edge -Wait -ArgumentList '--headless=new', '--disable-gpu', "--user-data-dir=`"$temp\$($p.name)`"", '--no-pdf-header-footer', "--print-to-pdf=`"$(Join-Path $Root "example-results\$($p.name).pdf")`"", "$page#$($p.hash)"
  "wrote example-results\$($p.name).pdf"
}

$script = @'
<script>setTimeout(async () => {
  const code = b => { let t = ''; b.forEach(x => t += String.fromCharCode(x)); return btoa(t); }, text = s => code(new TextEncoder().encode(s)), book = async s => code(new Uint8Array(await xlsx(s).arrayBuffer())), out = [];
  openMcc(); out.push(['example-results/all-campaigns.xlsx', await book(portSheets(portfolio().accounts))], ['sample-files-to-try/manager-account-report.csv', text(sampleMcc())], ['sample-files-to-try/experiment-report.csv', text(xpCsv())], ['sample-files-to-try/campaign-screenshot.png', code(new Uint8Array(await (await samplePicture()).arrayBuffer()))]);
  document.body.innerHTML = '<pre>' + out.map(([n, b]) => `FILE:${n}:${b};`).join('\n') + '</pre>';
}, 0)</script></body>
'@
[IO.File]::WriteAllText((Join-Path $temp 'page.html'), [IO.File]::ReadAllText((Join-Path $Root 'index.html')).Replace('</body>', $script), $utf8)
Start-Process $edge -Wait -RedirectStandardOutput (Join-Path $temp 'page.txt') -RedirectStandardError (Join-Path $temp 'log.txt') -ArgumentList '--headless=new', '--disable-gpu', "--user-data-dir=`"$temp\dom`"", '--virtual-time-budget=8000', '--dump-dom', ([uri](Join-Path $temp 'page.html')).AbsoluteUri
$found = [regex]::Matches([IO.File]::ReadAllText((Join-Path $temp 'page.txt')), 'FILE:([^:]+):([A-Za-z0-9+/=]+);')
if ($found.Count -ne 4) { throw "Expected 4 files, the page returned $($found.Count)." }
foreach ($m in $found) {
  $to = Join-Path $Root $m.Groups[1].Value.Replace('/', '\'); New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
  [IO.File]::WriteAllBytes($to, [Convert]::FromBase64String($m.Groups[2].Value)); "wrote $($m.Groups[1].Value)"
}

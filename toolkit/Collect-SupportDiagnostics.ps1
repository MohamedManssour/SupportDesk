#requires -Version 5.1
<#
Read-only Windows support checks. No service restart, software install, registry
edit, or automatic repair. Writes JSON and an HTML summary to OutputDirectory.
Use -Demo to generate explicitly simulated output without querying this device.
Live Windows checks still need a run on your Windows computer.
#>
[CmdletBinding()]
param(
    [ValidatePattern('^[a-zA-Z0-9 _-]{1,60}$')]
    [string]$DeviceAlias = 'LAB-PC-01',
    [ValidatePattern('^[a-zA-Z0-9.-]{1,253}$')]
    [string]$TargetHost = 'example.com',
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '../data/diagnostics'),
    [switch]$Demo
)

$ErrorActionPreference = 'Stop'
$checks = New-Object 'System.Collections.Generic.List[object]'
function Add-Check {
    param([string]$Id, [string]$Label, [string]$Status, [string]$Summary, [string]$Details = '')
    $checks.Add([ordered]@{ id = $Id; label = $Label; status = $Status; summary = $Summary; details = $Details })
}
function Html([object]$Value) { [System.Net.WebUtility]::HtmlEncode([string]$Value) }

if ($Demo) {
    $fixture = Join-Path $PSScriptRoot '../samples/diagnostic-demo.json'
    $report = Get-Content -LiteralPath $fixture -Raw | ConvertFrom-Json
    $report.collectedAt = [DateTime]::UtcNow.ToString('o')
    $report.deviceAlias = $DeviceAlias
} else {
    if ([Environment]::OSVersion.Platform -ne 'Win32NT') {
        throw 'Live collection requires Windows. Use -Demo for a simulated report on other systems.'
    }
    $os = $null
    try {
        $os = Get-CimInstance -ClassName Win32_OperatingSystem
        Add-Check 'os' 'Operating system' 'ok' $os.Caption ('Version: ' + $os.Version + '; build: ' + $os.BuildNumber)
    } catch { Add-Check 'os' 'Operating system' 'unavailable' 'The operating system query was unavailable.' }
    try {
        if (-not $os -or $os.TotalVisibleMemorySize -le 0) { throw 'No memory measurement.' }
        $totalGB = [Math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
        $freeGB = [Math]::Round($os.FreePhysicalMemory / 1MB, 1)
        $freePercent = [Math]::Round(100 * $os.FreePhysicalMemory / $os.TotalVisibleMemorySize, 1)
        $state = if ($freePercent -lt 10) { 'warning' } else { 'ok' }
        Add-Check 'memory' 'Available memory' $state ("$freeGB GB available of $totalGB GB") ("$freePercent percent available. Below 10 percent is a lab warning, not a diagnosis.")
    } catch {
        Add-Check 'memory' 'Available memory' 'unavailable' 'Memory information was unavailable.'
    }
    try {
        $disk = Get-CimInstance -ClassName Win32_LogicalDisk -Filter 'DriveType = 3' |
            Where-Object { $_.DeviceID -eq $env:SystemDrive } | Select-Object -First 1
        if (-not $disk -or $disk.Size -le 0) { throw 'No system drive measurement.' }
        $percent = [Math]::Round(100 * $disk.FreeSpace / $disk.Size, 1)
        $freeGB = [Math]::Round($disk.FreeSpace / 1GB, 1)
        $state = if ($percent -lt 15) { 'warning' } else { 'ok' }
        Add-Check 'disk' 'System-drive space' $state ("$freeGB GB free ($percent percent)") 'Below 15 percent is a lab warning. Review before any cleanup; this script deletes nothing.'
    } catch { Add-Check 'disk' 'System-drive space' 'unavailable' 'The disk query was unavailable.' }
    try {
        $spooler = Get-Service -Name Spooler
        $state = if ($spooler.Status -eq 'Running') { 'ok' } else { 'warning' }
        Add-Check 'spooler' 'Print Spooler' $state ('Service state: ' + $spooler.Status) 'A running service does not prove that a printer or queue works. No service was changed.'
    } catch { Add-Check 'spooler' 'Print Spooler' 'unavailable' 'Service information was unavailable.' }
    $dnsOk = $false
    try {
        $answers = @(Resolve-DnsName -Name $TargetHost -DnsOnly -QuickTimeout -ErrorAction Stop)
        if ($answers.Count -eq 0) { throw 'No DNS answer.' }
        $dnsOk = $true
        Add-Check 'dns' 'DNS lookup' 'ok' ("Resolved $TargetHost") ("Received $($answers.Count) DNS answer records. Addresses are omitted from the report.")
    } catch { Add-Check 'dns' 'DNS lookup' 'error' ("Could not resolve $TargetHost") 'Check the target spelling and compare with a known-good target before changing configuration.' }
    if ($dnsOk) {
        $client = New-Object System.Net.Sockets.TcpClient
        try {
            $pending = $client.BeginConnect($TargetHost, 443, $null, $null)
            if (-not $pending.AsyncWaitHandle.WaitOne(5000)) { throw 'TCP timeout.' }
            $client.EndConnect($pending)
            Add-Check 'tcp' 'TCP port 443' 'ok' ("Connected to $TargetHost on port 443") 'This checks a TCP connection only, not TLS, HTTP content, a proxy, or application health.'
        } catch { Add-Check 'tcp' 'TCP port 443' 'error' ("Connection to $TargetHost on port 443 failed") 'The connection failed or timed out. This result alone does not identify a firewall or server fault.' }
        finally { $client.Close() }
    } else { Add-Check 'tcp' 'TCP port 443' 'unavailable' 'Skipped because the DNS lookup failed.' }
    try {
        $events = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; Level = 2, 3; StartTime = (Get-Date).AddDays(-1) } -MaxEvents 3)
        $eventLines = @($events | ForEach-Object { $_.TimeCreated.ToUniversalTime().ToString('o') + ' | ID ' + $_.Id + ' | ' + $_.ProviderName + ' | level ' + $_.Level })
        Add-Check 'system-events' 'Recent System events' 'warning' ("Found $($events.Count) recent warning/error events (maximum 3 shown).") ($eventLines -join "`n")
    } catch {
        if ($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') {
            Add-Check 'system-events' 'Recent System events' 'ok' 'No matching warning/error events in the last 24 hours.'
        } else { Add-Check 'system-events' 'Recent System events' 'unavailable' 'Event metadata could not be read with this account.' 'No event messages, usernames, or Security-log records are collected.' }
    }
    $report = [ordered]@{
        schemaVersion = 1; source = 'live'; collectedAt = [DateTime]::UtcNow.ToString('o')
        deviceAlias = $DeviceAlias; checks = @($checks.ToArray())
    }
}

$folder = [IO.Path]::GetFullPath($OutputDirectory)
[IO.Directory]::CreateDirectory($folder) | Out-Null
$baseName = 'SupportDiagnostics-' + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-fff')
$jsonPath = Join-Path $folder ($baseName + '.json')
$htmlPath = Join-Path $folder ($baseName + '.html')
$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($jsonPath, ($report | ConvertTo-Json -Depth 8), $utf8)
$rows = @($report.checks | ForEach-Object {
    '<tr><th>' + (Html $_.label) + '</th><td>' + (Html $_.status) + '</td><td>' + (Html $_.summary) + '<pre>' + (Html $_.details) + '</pre></td></tr>'
}) -join "`n"
$origin = if ($report.source -eq 'demo-fixture') { 'SIMULATED SAMPLE - not collected from a device' } else { 'Live collector output - review before sharing' }
$html = @"
<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SupportDesk diagnostic summary</title><style>body{font:16px system-ui;max-width:1000px;margin:40px auto;padding:20px;color:#173e35}table{border-collapse:collapse;width:100%}td,th{border:1px solid #cddbd5;padding:14px;text-align:left;vertical-align:top}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px monospace}.origin{padding:16px;background:#fff0d6}</style>
<h1>SupportDesk diagnostic summary</h1><p class="origin">$(Html $origin)</p><p>$(Html $report.deviceAlias) | $(Html $report.collectedAt)</p>
<table><thead><tr><th>Check</th><th>Result</th><th>Evidence</th></tr></thead><tbody>$rows</tbody></table>
<p>Read-only checks. Results suggest next checks; they do not establish root cause or verify a repair.</p></html>
"@
[IO.File]::WriteAllText($htmlPath, $html, $utf8)
Write-Output ("JSON: " + $jsonPath)
Write-Output ("HTML: " + $htmlPath)
Write-Output 'Review both files before attaching the JSON to a fictional SupportDesk request.'

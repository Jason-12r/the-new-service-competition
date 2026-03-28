param(
    [string]$Title = 'Stitch Agent',
    [string]$Message = 'Task completed. Please review.',
    [int]$Repeat = 2,
    [int]$IntervalMs = 350
)

for ($i = 0; $i -lt $Repeat; $i++) {
    try {
        [System.Media.SystemSounds]::Asterisk.Play()
    } catch {
        try {
            [console]::beep(1200, 180)
        } catch {
            # no-op in silent environment
        }
    }
    Start-Sleep -Milliseconds $IntervalMs
}

try {
    $wshell = New-Object -ComObject WScript.Shell
    $null = $wshell.Popup($Message, 4, $Title, 64)
} catch {
    Write-Host ('[{0}] {1}' -f $Title, $Message)
}

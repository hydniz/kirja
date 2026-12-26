# Installs Kirja on Windows, or brings an installed one up to date. In PowerShell:
#   $env:KIRJA_REPOSITORY = 'example/kirja'
#   irm https://raw.githubusercontent.com/example/kirja/main/install.ps1 | iex
#
# The containers run in Docker Desktop. The scripts of Kirja are the same as on Mac and Linux and
# run in WSL, the Linux inside Windows. Missing parts are installed after a question. Afterwards
# the command "kirja" works in the terminal: kirja status, kirja backup, kirja update.
#
#   KIRJA_REPOSITORY  owner/name on GitHub
#   KIRJA_VERSION     a tag such as v1.0.0, or main
#
# Only plain ASCII in this file: Windows PowerShell 5 garbles everything else.

# Inside a function, because "exit" would close the window when the script comes through iex.
function Install-Kirja {
    $ErrorActionPreference = 'Stop'
    $german = (Get-UICulture).TwoLetterISOLanguageName -eq 'de'
    function Say($de, $en) { if ($german) { Write-Host $de } else { Write-Host $en } }
    function Confirm-Step($de, $en) {
        $question = if ($german) { "$de [ja]" } else { "$en [yes]" }
        return (Read-Host $question) -match '^\s*(j|ja|y|yes)?\s*$'
    }
    # Programs report problems on a second channel, which PowerShell 5 would take for a crash.
    function Test-Program([scriptblock] $run) {
        $ErrorActionPreference = 'Continue'
        try { & $run *> $null } catch { return $false }
        return $LASTEXITCODE -eq 0
    }
    function Wait-Until([scriptblock] $test, [int] $seconds) {
        $end = (Get-Date).AddSeconds($seconds)
        while (-not (& $test)) {
            if ((Get-Date) -gt $end) { return $false }
            Start-Sleep -Seconds 3
        }
        return $true
    }

    $repository = if ($env:KIRJA_REPOSITORY) { $env:KIRJA_REPOSITORY } else { 'example/kirja' }
    $version = if ($env:KIRJA_VERSION) { $env:KIRJA_VERSION } else { 'main' }
    # Both become part of a command.
    if ($repository -notmatch '^[\w.-]+/[\w.-]+$' -or $version -notmatch '^[\w./-]+$') {
        Say 'KIRJA_REPOSITORY oder KIRJA_VERSION stimmt nicht.' 'KIRJA_REPOSITORY or KIRJA_VERSION is wrong.'
        return
    }

    # --- WSL with a Linux -------------------------------------------------------------------------
    # Without this, wsl.exe writes UTF-16.
    $env:WSL_UTF8 = '1'
    $distribution = $null
    if (Get-Command wsl.exe -ErrorAction SilentlyContinue) {
        $ErrorActionPreference = 'Continue'
        $names = @(& wsl.exe --list --quiet 2> $null | ForEach-Object { ($_ -replace "`0", '').Trim() })
        $listed = $LASTEXITCODE -eq 0
        $ErrorActionPreference = 'Stop'
        # The ones of Docker, Podman and Rancher are not meant for people.
        if ($listed) {
            $distribution = $names |
                Where-Object { $_ -and $_ -notmatch '^(docker-desktop|podman-|rancher-desktop)' } |
                Select-Object -First 1
        }
    }
    if (-not $distribution) {
        Say 'Kirja braucht WSL mit Ubuntu, das Linux in Windows.' 'Kirja needs WSL with Ubuntu, the Linux inside Windows.'
        if (Confirm-Step 'Jetzt installieren? Windows fragt nach Adminrechten.' 'Install it now? Windows asks for admin rights.') {
            try {
                Start-Process wsl.exe -ArgumentList '--install', '-d', 'Ubuntu' -Verb RunAs -Wait
                Say 'Leg im Fenster von Ubuntu einen Benutzer an. Startet Ubuntu nicht von selbst, starte den Rechner neu.' `
                    'Create a user in the window of Ubuntu. If Ubuntu does not start by itself, restart the computer.'
            } catch {
                Say 'Das hat nicht geklappt. In einer PowerShell als Admin: wsl --install -d Ubuntu' `
                    'That did not work. In a PowerShell as admin: wsl --install -d Ubuntu'
            }
        }
        Say 'Starte danach diesen Befehl noch einmal.' 'Then run this command again.'
        return
    }

    # --- Docker Desktop ---------------------------------------------------------------------------
    $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (-not (Test-Path $desktop) -and -not (Get-Command docker.exe -ErrorAction SilentlyContinue)) {
        Say 'Es fehlt Docker Desktop.' 'Docker Desktop is missing.'
        if ((Get-Command winget.exe -ErrorAction SilentlyContinue) -and
            (Confirm-Step 'Jetzt mit winget installieren?' 'Install it now with winget?')) {
            & winget.exe install --exact --id Docker.DockerDesktop
        } else {
            Say 'Hier gibt es das: https://docs.docker.com/desktop/setup/install/windows-install' `
                'Get it here: https://docs.docker.com/desktop/setup/install/windows-install'
        }
        if (-not (Test-Path $desktop)) {
            Say 'Starte danach diesen Befehl noch einmal.' 'Then run this command again.'
            return
        }
    }
    $answers = { Test-Program { wsl.exe -d $distribution --exec docker info } }
    if (-not (& $answers)) {
        if (Test-Path $desktop) {
            Say 'Docker Desktop startet. Beantworte dort, was es beim ersten Mal wissen will.' `
                'Docker Desktop is starting. Answer there what it wants to know the first time.'
            Start-Process $desktop
        }
        if (-not (Wait-Until $answers 300)) {
            Say "Docker antwortet in $distribution nicht. Schalte in Docker Desktop unter Settings, Resources, WSL integration $distribution ein und starte diesen Befehl noch einmal." `
                "Docker does not answer in $distribution. In Docker Desktop, turn on $distribution under Settings, Resources, WSL integration, and run this command again."
            return
        }
    }

    # --- Kirja, with the same script as everywhere else -------------------------------------------
    $env:KIRJA_REPOSITORY = $repository
    $env:KIRJA_VERSION = $version
    # Hands the variables on to Linux. The language of Windows also counts there.
    $before = $env:WSLENV, $env:LANG
    $env:LANG = if ($german) { 'de_DE.UTF-8' } else { 'C.UTF-8' }
    $env:WSLENV = (@($before[0], 'KIRJA_REPOSITORY/u', 'KIRJA_VERSION/u', 'LANG/u') | Where-Object { $_ }) -join ':'
    $source = "https://raw.githubusercontent.com/$repository/$version/install.sh"
    # No double quotes and no dollar signs in here, PowerShell 5 loses them on the way.
    & wsl.exe -d $distribution --exec sh -c "cd && curl -fsSL $source -o .kirja-install.sh && sh .kirja-install.sh"
    $worked = $LASTEXITCODE -eq 0
    $env:WSLENV, $env:LANG = $before
    if (-not $worked) {
        Say 'Die Installation ist nicht fertig geworden. Oben steht, warum.' 'The installation did not finish. The reason is above.'
        return
    }

    # --- The command "kirja" ----------------------------------------------------------------------
    $path = & wsl.exe -d $distribution --exec sh -c 'cd && cd kirja && pwd'
    # Windows looks for commands in this folder, so nothing has to be changed for it.
    $folder = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps'
    New-Item -ItemType Directory -Force $folder | Out-Null
    $lines = '@echo off', "wsl.exe -d `"$distribution`" --exec `"$path/kirja.sh`" %*"
    Set-Content -Path (Join-Path $folder 'kirja.cmd') -Value $lines -Encoding Ascii
    Say 'Im Terminal geht jetzt: kirja status, kirja backup, kirja update' `
        'In the terminal you can now use: kirja status, kirja backup, kirja update'
    Say 'Damit Kirja nach einem Neustart von selbst da ist, muss Docker Desktop beim Anmelden starten (Settings, General).' `
        'To have Kirja back after a restart, let Docker Desktop start when you sign in (Settings, General).'
}

Install-Kirja

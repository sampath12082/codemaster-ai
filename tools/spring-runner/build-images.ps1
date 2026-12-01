# Builds the two offline Spring grading images (codemaster/spring-runner, codemaster/spring-runner-security).
# Run once on the grading host, and again after changing a harness pom or the driver.
#
#   powershell -ExecutionPolicy Bypass -File tools\spring-runner\build-images.ps1
#   powershell -ExecutionPolicy Bypass -File tools\spring-runner\build-images.ps1 -Mvn "C:\path\to\mvn.cmd"
#
# Needs Maven (resolves the harness dependencies) and Docker. Maven needs network access the first
# time, or a populated local repository.
param(
    [string]$Mvn = $(if ($env:MVN) { $env:MVN } else { 'mvn' })
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$repo = (Resolve-Path (Join-Path $root '..\..')).Path
$staging = Join-Path $root '.build'

$images = @(
    @{ Harness = 'spring-grader'; Image = 'codemaster/spring-runner:3.5' },
    @{ Harness = 'spring-grader-security'; Image = 'codemaster/spring-runner-security:3.5' }
)

foreach ($item in $images) {
    $stage = Join-Path $staging $item.Harness
    if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
    New-Item -ItemType Directory -Force -Path (Join-Path $stage 'lib'), (Join-Path $stage 'src') | Out-Null

    $pom = Join-Path $repo "tools\$($item.Harness)\pom.xml"
    Write-Host "Resolving dependencies for $($item.Harness)"
    & $Mvn -B -q -f $pom dependency:copy-dependencies '-DincludeScope=test' "-DoutputDirectory=$stage\lib"
    if ($LASTEXITCODE -ne 0) { throw "dependency resolution failed for $($item.Harness)" }

    # Harness sources only (the test folder holds nothing the image needs), plus the driver.
    Copy-Item -Recurse -Force (Join-Path $repo "tools\$($item.Harness)\src\main\java\*") (Join-Path $stage 'src')
    Copy-Item -Recurse -Force (Join-Path $root 'driver\*') (Join-Path $stage 'src')
    Copy-Item (Join-Path $root 'Dockerfile') $stage

    Write-Host "Building $($item.Image)"
    docker build -t $item.Image $stage
    if ($LASTEXITCODE -ne 0) { throw "docker build failed for $($item.Image)" }
}
Write-Host 'Built codemaster/spring-runner:3.5 and codemaster/spring-runner-security:3.5'

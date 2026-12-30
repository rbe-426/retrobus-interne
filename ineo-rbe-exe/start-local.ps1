[CmdletBinding()]
param([switch]$BuildOnly)

$ErrorActionPreference = 'Stop'
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$msbuild = (Get-Command msbuild.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source)
if (-not $msbuild -and (Test-Path $vswhere)) {
    $msbuild = & $vswhere -latest -products * -requires Microsoft.Component.MSBuild -find 'MSBuild\**\Bin\MSBuild.exe' | Select-Object -First 1
}
if (-not $msbuild) { throw 'MSBuild introuvable : installer Visual Studio Build Tools (.NET desktop).' }
$project = Join-Path $PSScriptRoot 'src\IneoRbe.Planning\IneoRbe.Planning.csproj'
# C# Dev Kit injects .NET 10 project-data tasks into integrated terminals.
# They cannot run in the .NET Framework MSBuild used by this application.
& $msbuild $project /p:Configuration=Debug /p:Platform=AnyCPU /nologo /v:minimal /nodeReuse:false /p:UseSharedCompilation=false /p:EnableProjectDataOnBuild=false
if ($LASTEXITCODE -ne 0) { throw 'Compilation locale en echec. Aucun lancement.' }
$exe = Join-Path $PSScriptRoot 'src\IneoRbe.Planning\bin\Debug\IneoRbe.Planning.exe'
if (-not $BuildOnly) { Start-Process -FilePath $exe -ArgumentList '/local' }

$ErrorActionPreference = 'Stop'
$destination = 'C:\Users\Legion S7\Desktop\Projects\FormMemory'
if (Test-Path -LiteralPath $destination) {
    throw "Destination already exists: $destination. Choose a new folder or copy an update manually."
}
if (-not (Test-Path -LiteralPath (Split-Path -Parent $destination))) {
    throw 'The requested Projects folder could not be found.'
}
Copy-Item -LiteralPath $PSScriptRoot -Destination $destination -Recurse
Write-Host "Project copied to $destination"
Write-Host 'Open brave://extensions, enable Developer mode, choose Load unpacked, and select this folder.'

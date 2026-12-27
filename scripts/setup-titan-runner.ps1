$ErrorActionPreference = "Stop"

$nodeVersionText = node -p "process.versions.node"
if (-not $nodeVersionText) { throw "Node.js 22 or newer is required." }
$nodeVersion = [Version]$nodeVersionText
if ($nodeVersion.Major -lt 22) { throw "Node.js 22 or newer is required. Found $nodeVersionText." }

Write-Host "Installing repository dependencies..."
npm install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "npm install failed." }

$key = [Environment]::GetEnvironmentVariable("TITAN_RUNNER_KEY", "User")
if (-not $key) {
    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    $key = [Convert]::ToHexString($bytes).ToLowerInvariant()
    [Environment]::SetEnvironmentVariable("TITAN_RUNNER_KEY", $key, "User")
    Write-Host "Created a private runner key in your Windows user environment. It is not printed or committed."
}
$env:TITAN_RUNNER_KEY = $key

Write-Host "Adding safe validation tasks..."
node server/runner/enqueue.js repo.unit-tests "Run full repository unit tests"
if ($LASTEXITCODE -ne 0) { throw "Could not enqueue unit tests." }
node server/runner/enqueue.js repo.build "Run production Vite build" 1
if ($LASTEXITCODE -ne 0) { throw "Could not enqueue production build." }

Write-Host "Running the validation batch..."
npm run runner:once
if ($LASTEXITCODE -ne 0) { throw "Runner execution failed. Inspect .titan-runner/state.health.json." }

Write-Host "Runner smoke batch finished. Health: .titan-runner/state.health.json"
Write-Host "To keep the local worker polling, open a new PowerShell session and run: npm run runner:worker"

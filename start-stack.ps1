# Start the Docker Compose stack, rebuild images if needed, and open the UI in Chrome
# This script is safe to run repeatedly. Docker Compose will only rebuild images when source files have changed.

# Navigate to the project directory (ensure this script is run from the project root)
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectDir

# Pull latest images (if any) and rebuild the services
Write-Host "Starting Docker Compose..."
# The --build flag forces image rebuild; if no source changes, Docker will use cache, so it's fast.
# The -d flag runs containers in detached mode.

docker compose up -d --build

# Give containers a moment to start (adjust if needed)
Write-Host "Waiting for services to become ready..."
Start-Sleep -Seconds 12

# Test the backend health endpoint (using the native curl executable to avoid PowerShell alias)
Write-Host "Testing backend health endpoint..."
$healthUrl = "http://localhost:3000/health"
try {
    $response = & curl.exe -s $healthUrl
    Write-Host "Health response:`n$response"
} catch {
    Write-Warning "Could not reach health endpoint. Check if the backend container is running."
}

# Open the frontend UI in Chrome (adjust path if Chrome is installed elsewhere)
$chromePath = "chrome.exe"
$uiUrl = "http://localhost:3001"
Write-Host "Opening UI in Chrome: $uiUrl"
Start-Process $chromePath $uiUrl

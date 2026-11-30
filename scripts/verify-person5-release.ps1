param(
    [switch]$RunDependencyAudit
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Assert-NativeSuccess {
    param([string]$Name)
    if ($LASTEXITCODE -ne 0) {
        throw "$Name failed (exit code $LASTEXITCODE)."
    }
}

function Heading {
    param([string]$Title)
    Write-Host ''
    Write-Host "=== $Title ===" -ForegroundColor Cyan
}

$repo = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$previousNodeEnv = [Environment]::GetEnvironmentVariable('NODE_ENV','Process')

$person5Tests = @(
    'tests/access-token.test.js',
    'tests/agricultural-product-http.test.js',
    'tests/agricultural-product-service.test.js',
    'tests/auth-http.test.js',
    'tests/auth-login-enumeration.test.js',
    'tests/auth-models.test.js',
    'tests/auth-rate-limit.test.js',
    'tests/auth-registration-race.test.js',
    'tests/auth-service.test.js',
    'tests/auth-validator.test.js',
    'tests/economic-activity-http.test.js',
    'tests/economic-activity-model.test.js',
    'tests/economic-activity-service.test.js',
    'tests/facility-http.test.js',
    'tests/facility-model.test.js',
    'tests/facility-service.test.js',
    'tests/http-security.test.js',
    'tests/jwt-secret.test.js',
    'tests/password-hasher.test.js',
    'tests/person5-openapi-contract.test.js'
)

$person5JsFiles = @(
    'migrations/20261125000150-person5-agricultural-product-name-checks.js',
    'migrations/20261125000200-person5-economic-activity-name-en-check.js',
    'scripts/person5-db-safety-selftest.js',
    'tests/integration/helpers/person5-database-safety.js'
)

$person5Docs = @(
    'docs/person5.openapi.yaml'
)

Push-Location $repo
try {
    Heading '1. Git branch and staging (read-only)'
    $branch = (& git branch --show-current).Trim()
    Assert-NativeSuccess 'Git branch check'
    if ($branch -ne 'thaer') { throw "Expected thaer branch, found $branch" }

    $staged = @(& git diff --cached --name-only)
    Assert-NativeSuccess 'Staged changes check'
    if ($staged.Count -gt 0) { throw 'Unexpected staged files. No verification was run.' }

    $before = (& git -c core.safecrlf=false status --porcelain=v1 --untracked-files=all) -join "`n"
    Assert-NativeSuccess 'Initial Git status'

    Heading '2. Source and documentation inventory'
    foreach ($item in ($person5Tests + $person5JsFiles + $person5Docs)) {
        if (-not (Test-Path -LiteralPath $item -PathType Leaf)) {
            throw "Missing Person 5-owned file: $item"
        }
    }
    Write-Host 'All required Person 5 test, migration and documentation files exist: PASS'

    Heading '3. .env ignore rules'
    & git check-ignore -q .env
    Assert-NativeSuccess '.env ignore'
    & git check-ignore -q .env.test
    Assert-NativeSuccess '.env.test ignore'
    $trackedSecrets = @(& git ls-files -- .env .env.test)
    Assert-NativeSuccess 'Tracked .env check'
    if ($trackedSecrets.Count -gt 0) { throw 'Real .env files are tracked.' }
    Write-Host 'Real .env files are ignored and not tracked: PASS'

    Heading '4. Offline database guard self-tests (NO database access)'
    & node 'scripts/person5-db-safety-selftest.js'
    Assert-NativeSuccess 'Person 5 DB safety self-test'

    Heading '5. New migration / helper JS syntax (NO migrations run)'
    foreach ($item in $person5JsFiles) {
        & node --check $item
        Assert-NativeSuccess "Syntax: $item"
    }
    Write-Host 'Selected Person 5 JavaScript syntax: PASS'

    Heading '6. TypeScript build (writes ignored dist only)'
    & npm run build
    Assert-NativeSuccess 'TypeScript build'

    Heading '7. Person 5 Unit and HTTP tests ONLY'
    $jest = Join-Path $repo 'node_modules\.bin\jest.cmd'
    if (-not (Test-Path -LiteralPath $jest -PathType Leaf)) {
        throw 'Local Jest executable missing. Run npm install through an approved workflow first.'
    }
    $env:NODE_ENV = 'test'
    & $jest --config jest.config.js --runInBand --runTestsByPath @person5Tests
    Assert-NativeSuccess 'Person 5 Unit/HTTP tests'

    if ($RunDependencyAudit) {
        Heading '8. Optional production dependency audit (network required)'
        & npm audit --omit=dev --audit-level=moderate
        Assert-NativeSuccess 'Production dependency audit'
    }

    Heading '9. Final whitespace and source inventory'
    & git diff --check
    Assert-NativeSuccess 'Git diff whitespace check'
    $after = (& git -c core.safecrlf=false status --porcelain=v1 --untracked-files=all) -join "`n"
    Assert-NativeSuccess 'Final Git status'
    if ($before -cne $after) {
        throw 'Git working tree status changed during verification.'
    }

    Write-Host ''
    Write-Host 'PERSON 5 OFFLINE RELEASE PREFLIGHT: PASS' -ForegroundColor Green
    Write-Host 'Git status unchanged: PASS'
    Write-Host 'Database migrations executed: NONE'
    Write-Host 'PostgreSQL integration executed: NONE'
    Write-Host 'Do NOT run npm run test:village:integration or this file as a substitute.'
    Write-Host 'Real isolated integration is verified separately with the previously approved V3 harness.'
    Write-Host 'Git add/commit/push/merge: NONE'
}
finally {
    if ($null -eq $previousNodeEnv) {
        Remove-Item Env:\NODE_ENV -ErrorAction SilentlyContinue
    }
    else {
        $env:NODE_ENV = $previousNodeEnv
    }
    Pop-Location
}

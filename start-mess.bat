@echo off
setlocal
cd /d "%~dp0"

echo [1/4] Pulling latest changes from GitHub...
git pull

echo [2/4] Installing dependencies...
call npm install

echo [3/4] Building production app...
call npm run build
if errorlevel 1 (
  echo Build failed!
  pause
  exit /b 1
)

echo.
echo Your local Wi-Fi IPv4 address(es):
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do echo   http://%%a:3000
echo   http://localhost:3000
echo.
echo [4/4] Starting Dhyanwardhini Mess on port 3000...
call npm run start -- -H 0.0.0.0 -p 3000
pause

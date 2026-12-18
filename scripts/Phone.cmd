@echo off
if not exist "%ProgramFiles%\Tailscale\tailscale.exe" (
  echo Install Tailscale from https://tailscale.com/download/windows and sign in first.
  pause
  exit /b 1
)
echo Keep AutoMate and this window open. Ctrl+C stops sharing.
"%ProgramFiles%\Tailscale\tailscale.exe" serve 17861
if errorlevel 1 pause

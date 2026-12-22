@echo off
setlocal
rem Opens miniForestCamp in Google Chrome (known-good browser for this project).
set "HERE=%~dp0"
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
if exist "%CHROME%" (
  start "" "%CHROME%" --new-window "%HERE%index.html"
) else (
  echo Google Chrome not found in standard paths. Opening index.html in the default browser...
  start "" "%HERE%index.html"
)

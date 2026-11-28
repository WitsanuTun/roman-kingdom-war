@echo off
cd /d "%~dp0"
set "ROMAN_OPEN=1"
if /I "%~1"=="--lan" set "ROMAN_HOST=0.0.0.0"
node server.mjs
pause


@echo off
cd /d "%~dp0"
node tools/launch.mjs --browser-only
if errorlevel 1 pause

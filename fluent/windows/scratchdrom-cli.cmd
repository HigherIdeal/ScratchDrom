@echo off
start "" /b /wait "%~dp0ScratchDrom.exe" --cli %*
exit /b %errorlevel%

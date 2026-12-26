@echo off
title FrameCrew
cd /d "%~dp0"
node scripts\stop-office.mjs --force
timeout /t 3 >nul

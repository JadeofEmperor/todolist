@echo off
chcp 65001 >nul
title Todo List
cd /d "%~dp0"
start "" "http://localhost:3000"
npx --yes serve -l 3000 dist
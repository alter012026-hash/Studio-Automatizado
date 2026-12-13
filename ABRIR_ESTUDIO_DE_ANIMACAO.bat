@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -c "import sys" >nul 2>nul
  if not errorlevel 1 (
    ".venv\Scripts\python.exe" server.py --turma
    goto fim
  )
)
where py >nul 2>nul
if not errorlevel 1 (
  py -3 server.py --turma
  goto fim
)
where python >nul 2>nul
if not errorlevel 1 (
  python server.py --turma
  goto fim
)
echo Instale o Python 3 para abrir o Estudio de Animacao.
:fim
pause

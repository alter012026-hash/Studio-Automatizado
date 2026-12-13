@echo off
setlocal
cd /d "%~dp0"
if not exist "tools\ffmpeg.exe" (
  echo FFmpeg nao encontrado na pasta tools.
  goto fim
)
"tools\ffmpeg.exe" -version
if errorlevel 1 (
  echo.
  echo O executavel nao abriu. Mantenha o EXE e as DLLs juntos na pasta tools.
  goto fim
)
"tools\ffmpeg.exe" -hide_banner -encoders 2>nul | findstr /R /C:" libx264 "
if errorlevel 1 (
  echo.
  echo Codificador libx264 indisponivel.
) else (
  echo.
  echo Tudo pronto para exportar MP4. Abra o Estudio de Animacao.
)
:fim
pause

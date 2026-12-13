@echo off
setlocal
cd /d "%~dp0"
echo Configuracao opcional da voz neural do Estudio de Animacao.
echo O editor e os projetos com falas prontas funcionam sem esta etapa.
echo.
if exist ".venv\Scripts\python.exe" goto instalar
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -m venv .venv
) else (
  python -m venv .venv
)
if errorlevel 1 goto voz_indisponivel
:instalar
.venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements.txt
if errorlevel 1 goto voz_indisponivel
.venv\Scripts\python.exe -m piper.download_voices pt_BR-faber-medium pt_BR-cadu-medium pt_BR-jeff-medium --data-dir models
if errorlevel 1 goto modelo_indisponivel
echo.
echo Voz local instalada. Execute ABRIR_ESTUDIO_DE_ANIMACAO.bat.
goto fim
:voz_indisponivel
echo.
echo A voz local nao foi instalada. Confira as mensagens acima.
echo O instalador usa pacotes prontos. Nenhuma compilacao do Piper sera iniciada.
goto usar_estudio
:modelo_indisponivel
echo.
echo O Piper foi instalado, mas o download do modelo de voz nao terminou.
:usar_estudio
echo Execute ABRIR_ESTUDIO_DE_ANIMACAO.bat para editar e exportar normalmente.
echo Importe um JSON com falas prontas ou use Enviar fala com um MP3 ou WAV.
:fim
pause

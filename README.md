# Stickman Studio

Editor local para criar vídeos narrados com personagem Stickman. O fluxo principal
reúne roteiro, direção visual, timeline de takes, narração, edição e exportação.

## Iniciar no Windows

1. Extraia a pasta inteira.
2. Execute ABRIR_ESTUDIO_DE_ANIMACAO.bat.
3. No navegador, abra Robô de Roteiro para iniciar uma produção.

Em outros sistemas, execute python3 server.py e abra o endereço informado pelo
servidor. Python 3 é necessário.

## Fluxo de produção

1. **Estilo:** defina o visual e a descrição fixa do protagonista.
2. **Roteiro:** conecte sua chave Groq, preencha o briefing e gere o roteiro, o plano de áudio e o storyboard. Também é possível criar ou continuar uma série.
3. **Direção:** escolha o formato, as legendas e o acabamento.
4. **Montagem:** envie uma grade de takes e a narração, pré-visualize os recortes
   e ajuste cada cena.
5. **Edição:** refine câmera, cenário, áudio e movimento.
6. **Exportação:** gere WebM ou MP4 localmente.

A geração de imagens pode ser feita na ferramenta que você preferir. A montagem,
o recorte da grade, a organização das cenas, a sincronização e a renderização
ocorrem no computador, sem depender de uma skill em nuvem.

## Roteiros Groq e continuidade de séries

No Robô de Roteiro, informe uma chave de API Groq e o ID do modelo. A chave
permanece apenas na sessão do navegador e é encaminhada pelo servidor local para
a API de Chat Completions do Groq; ela não é incluída no projeto nem na playlist.
O Groq retorna narração, storyboard numerado, plano de áudio, resumo, fios em
aberto, gancho do próximo episódio e uma bíblia de continuidade.

As playlists de séries e seus episódios ficam salvos no armazenamento local do
navegador. Ao escolher uma série, o estúdio mostra o próximo número e envia ao
Groq a bíblia, o histórico recente, os ganchos e os elementos já estabelecidos.
Depois de gerar, use **Usar roteiro e takes no estúdio** para preencher a
narração e o plano da timeline. A opção de prompt manual continua disponível.
Para continuar uma série antiga que ainda não está na playlist, informe o número
do próximo episódio e resuma os episódios anteriores no campo de continuidade;
após a geração, a série aparece na lista automaticamente.

## Presets visuais e kit de publicação

O catálogo reúne 20 direções visuais adaptadas do projeto Stickman Video
Director. Elas ajudam a orientar o roteiro e os prompts para os takes; não
trocam automaticamente o desenho do motor local. Consulte
THIRD_PARTY_NOTICES.md para atribuição e licença.

O Kit de publicação copia um prompt para preparar miniatura, títulos,
descrições, hashtags e comentário fixado. Revise esses materiais antes de
publicar. A publicação direta em redes sociais ainda não está conectada.

## Narração e áudio

A narração pode ser importada em MP3/WAV ou gerada com Cartesia. Em Áudio,
escolha o motor, informe uma chave API da Cartesia, busque uma voz e selecione a
atuação. A chave não é gravada no projeto; a geração consome os créditos da conta
Cartesia. O ajuste de emoção por parâmetro é usado para inglês; em outros idiomas,
a API segue o conteúdo e a pontuação do texto.

Também é possível gerar voz localmente com eSpeak NG ou Piper, quando instalado.
FFmpeg e Rhubarb permitem conversão MP4 e sincronização fonética; a sincronia por
volume funciona sem essas ferramentas.

## Projetos

Use Salvar projeto para guardar um JSON com as cenas, narração, trilha,
imagens e configurações. Abrir projeto carrega arquivos exportados pelo
Stickman Studio.

Os vídeos são renderizados quadro a quadro. O tempo de exportação depende da
duração, resolução e desempenho do computador. Para uma prévia rápida, use
540 px; para o arquivo final, escolha 720 ou 1080 px.

## Pacote ARM64 para Windows

O pacote inclui o FFmpeg indicado para Windows ARM64 em tools. Mantenha o
executável e as bibliotecas DLL juntos. VERIFICAR_FFMPEG.bat confere se o
codificador H.264 está disponível. O instalador opcional de voz neural pode ser
executado em configurar_windows.bat.

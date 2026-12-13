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
2. **Roteiro:** preencha o briefing e prepare um prompt editável.
3. **Direção:** escolha o formato, as legendas e o acabamento.
4. **Montagem:** envie uma grade de takes e a narração, pré-visualize os recortes
   e ajuste cada cena.
5. **Edição:** refine câmera, cenário, áudio e movimento.
6. **Exportação:** gere WebM ou MP4 localmente.

A geração de imagens pode ser feita na ferramenta que você preferir. A montagem,
o recorte da grade, a organização das cenas, a sincronização e a renderização
ocorrem no computador, sem depender de uma skill em nuvem.

## Administração e produto

Acesse **Administração** no cabeçalho. Na primeira execução, crie uma senha de pelo menos 12 caracteres e use o código de configuração impresso no terminal do servidor. A senha é armazenada como hash; a sessão administrativa expira em oito horas. O painel salva as imagens do carrossel, padrões de produção e destinos dos seus canais no arquivo privado do usuário, fora da pasta servida pelo navegador. Exporte um backup administrativo para transferir ou restaurar as configurações.

Este pacote ainda é uma instalação local para um proprietário. Cadastro público, login por usuário, assinaturas, cobrança e postagem automática não estão ativos. Para vender como SaaS, o próximo passo é um backend com banco multiusuário, segregação dos projetos e mídias, checkout recorrente e webhooks validados que atualizem os direitos de acesso no servidor. O painel apresenta esse estado e a sequência de evolução.

## Continuidade de séries com Groq

Na etapa **2 · Robô Guiado**, use **Playlist de criação · Groq** para abrir uma série deste projeto ou começar outra. Informe o episódio mais recente, o resumo e o gancho pendente; a Groq propõe o episódio seguinte com narração e plano de takes. Revise os campos e selecione **Salvar no histórico e usar no roteiro** para levar o conteúdo à montagem.

Informe sua chave API Groq no painel. Ela é enviada ao servidor local somente durante a geração e não é gravada no projeto. O histórico de episódios fica no JSON quando você usa **Salvar projeto**.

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

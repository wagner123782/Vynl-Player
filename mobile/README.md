# Vynl Mobile

Player de música offline para celular, derivado do Vynl original. É uma PWA mobile-first que também pode ser empacotada como app Android via Capacitor.

Tudo fica no aparelho: os arquivos de áudio e as capas são guardados em IndexedDB, e biblioteca, playlists, curtidas, histórico, fila e preferências ficam em `localStorage`. Não há conta, servidor nem nuvem.

## Funcionalidades

### Biblioteca e pastas do aparelho

- **Adicionar pastas**: selecione uma ou mais pastas do aparelho (app Android usa o seletor oficial do Android/SAF; PWA em Chrome/Edge desktop usa a File System Access API). As pastas ficam salvas — não é preciso adicioná-las de novo ao abrir o app.
- **Varredura automática**: ao abrir o app (ou no botão “Atualizar biblioteca”), as pastas e subpastas são percorridas e todo arquivo de áudio compatível (MP3, M4A, FLAC, WAV, OGG, Opus etc.) é encontrado, lido e organizado. Arquivos novos entram sozinhos; duplicados são pulados (por identidade do arquivo + nome/tamanho).
- **Navegação pelas pastas originais**: a categoria “Pastas” mostra as pastas conectadas (com atualizar/remover) e permite navegar por subpastas, tocando ou embaralhando o que encontrar.
- **Categorias automáticas por metadados**: Todas as músicas, Artistas, Álbuns, Gêneros, Pastas, Favoritas, Adicionadas recentemente e Mais reproduzidas.
- **Página de artista**: nome, capa, lista de álbuns e todas as músicas. **Página de álbum**: nome, capa, artista, ano e faixas (ordenadas por número da faixa).
- **Busca** por músicas, artistas e álbuns; **ordenação** por nome, artista, álbum, duração e data de adição.

### Importar músicas

Seção “Importar músicas” com três fontes:

1. **Do aparelho**: escolher arquivos avulsos ou adicionar pastas (acima).
2. **YouTube**: busca pelo nome/artista usando a **API oficial** do YouTube (configure a chave em Ajustes → Integrações; sem a chave, a busca abre o YouTube no navegador). O Vynl **não baixa áudio do YouTube** — por respeito aos termos de uso e aos direitos autorais, baixe apenas o que você tem o direito de usar e importe os arquivos.
3. **Fontes que autorizam download**: integração com o **Internet Archive** (busca, licença do item e download dos arquivos de áudio direto para a biblioteca). O download sempre pede confirmação e orienta a conferir a licença.

Os arquivos importados/baixados são salvos na biblioteca do Vynl (armazenamento do app) e entram automaticamente nas categorias.

### Gerenciamento

- Playlists (criar, renomear, excluir, adicionar/remover faixas), curtidas e histórico de reprodução.
- **Editar metadados**: título, artista, álbum, gênero, **ano** e **número da faixa**, além da capa.
- **Remover da biblioteca mantendo o arquivo original** (a música não é reimportada na próxima varredura).
- **Excluir o arquivo original do aparelho** com confirmação (somente faixas vindas de pastas Android; requer permissão de escrita).

### Reprodução

- Player completo com play/pause, anterior/próxima, fila, modo aleatório, repetição (fila/faixa), **controle de volume também na tela “Tocando agora”**, seek interativo com duração e tempo atual, reprodução contínua, rádio automática opcional e timer de sono.
- Reprodução em segundo plano no Android via Media Session (notificação e controles na tela de bloqueio, foreground service de mídia).

### Visual e app

- 23 temas visuais (Padrão, Anos 2000, Cyberpunk, Matrix, Neon Noir, Vaporwave, entre outros), com opção de imagem de fundo personalizada em Ajustes → Aparência.
- PWA instalável com funcionamento offline (service worker).
- Integração Android: botão físico de voltar, barras do sistema acompanhando o tema claro/escuro, logo do app no topo e splash/ícone próprios.

## Estrutura

```
mobile/
├── capacitor.config.json   # configuração do Capacitor (appId com.vynl.mobile)
├── package.json            # scripts de build, servidor local e Android
├── scripts/
│   ├── build.mjs           # gera os bundles em www/js/vendor
│   ├── serve.mjs           # servidor estático local (porta 4173)
│   └── themes.mjs          # gerador auxiliar de www/js/themes.js
├── src/vendor/             # entradas dos bundles (music-metadata e Capacitor + plugin LocalMusic)
├── www/                    # aplicação web (PWA)
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── sw.js
│   ├── css/                # app.css e themes.css
│   ├── icons/              # ícones PWA
│   └── js/                 # app.js (views), player.js, store.js (dados/agregações),
│                           # library.js (pastas/varredura), sources.js (YouTube/Internet Archive),
│                           # media.js (metadados), db.js (IndexedDB), utils.js, themes.js, icons.js
└── android/                # projeto Android gerado pelo Capacitor
    └── app/src/main/java/com/vynl/mobile/
        ├── MainActivity.java       # registra o plugin LocalMusic
        └── LocalMusicPlugin.java   # pastas/áudios via SAF (escolher, varrer, ler, excluir)
```

## Rodar a PWA localmente

Requisitos: Node.js 22+.

```bash
cd mobile
npm install
npm run serve
```

Acesse `http://localhost:4173`. Para testar como app instalado no celular, use HTTPS ou `localhost`.

Os bundles de `www/js/vendor/` já são versionados. Se alterar `src/vendor/` ou atualizar dependências, rode:

```bash
npm run build
```

## Android

Requisitos:

- Node.js 22+
- JDK 21
- Android SDK com `platform-tools`, `platforms;android-36` e `build-tools;36.0.0`
- Variável `ANDROID_HOME` apontando para o SDK (por exemplo, `~/Android/Sdk`)

Sincronizar os arquivos web e compilar o APK debug:

```bash
cd mobile
npm install
npm run build
npx cap sync android
npm run apk
```

O APK é gerado em:

```
mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

Instalar em um aparelho conectado:

```bash
adb install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

Para abrir o projeto no Android Studio:

```bash
npm run android
```

O projeto usa o appId `com.vynl.mobile`, `minSdkVersion 24`, `compileSdkVersion 36` e `targetSdkVersion 36`. O plugin `@capgo/capacitor-media-session` já declara as permissões de foreground service de reprodução de mídia.

## Dados e privacidade

- Áudio, capas e handles de pastas: IndexedDB `vynl-mobile` (stores `audio`, `covers`, `backgrounds` e `handles`).
- Biblioteca, playlists, curtidas, histórico, pastas conectadas, arquivos ignorados, fila e ajustes: `localStorage` na chave `vynl.mobile.v1`.
- No Android, o acesso às pastas usa permissões persistidas do SAF (concedidas por você no seletor do sistema); podem ser revogadas em Ajustes do Android → Apps → Vynl → Arquivos/mídia, ou removendo a pasta em Biblioteca → Pastas.
- Nada é enviado para servidores. Acessos externos opcionais: fontes do Google Fonts (temas), API oficial do YouTube (somente se você cadastrar sua chave) e Internet Archive (busca/download das fontes livres). Sem internet o app funciona offline com a biblioteca local.
- Para apagar tudo, use **Ajustes → Apagar biblioteca**. Isso remove músicas, capas, playlists e histórico do aparelho (as pastas conectadas permanecem).

## Limitações

- O Vynl **não baixa áudio do YouTube** (nem extraí/converte): a integração oficial por lá se limita a buscar, mostrar informações e abrir links, conforme os termos de uso da plataforma. Downloads ficam restritos a fontes que autorizam (Internet Archive).
- A varredura de pastas depende da plataforma: no Android usa o plugin nativo (SAF); na PWA, só funciona em navegadores desktop baseados em Chromium (Chrome/Edge), que oferecem o seletor de pastas. Em celulares com a PWA instalada, use “Escolher arquivos”.
- Handles de pastas na PWA podem exigir reautorização após algum tempo (o app avisa na categoria Pastas).
- Os recursos de YouTube Music do projeto original (player interno, rádios, playlists do YouTube) continuam na versão web do Vynl, que depende de PHP/`yt-dlp` no servidor.
- O APK gerado por `npm run apk` é debug (assinado com chave de debug). Para distribuir, gere um release assinado no Android Studio.

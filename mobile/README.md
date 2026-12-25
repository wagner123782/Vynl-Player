# Vynl Mobile

Player de música offline para celular, derivado do Vynl original. É uma PWA mobile-first que também pode ser empacotada como app Android via Capacitor.

Tudo fica no aparelho: os arquivos de áudio e as capas são guardados em IndexedDB, e biblioteca, playlists, curtidas, histórico, fila e preferências ficam em `localStorage`. Não há conta, servidor nem nuvem.

## Funcionalidades

- Importação de MP3, M4A/AAC, FLAC, WAV, OGG e Opus com leitura de título, artista, álbum, gênero, duração e capa direto dos arquivos.
- Biblioteca com busca, filtro por gênero e ordenação, além de edição de metadados e capa.
- Playlists (criar, renomear, excluir, adicionar/remover faixas), curtidas e histórico de reprodução.
- Player completo com seek, fila, modo aleatório, repetição, volume, timer de sono e rádio automática opcional.
- 23 temas visuais (Padrão, Anos 2000, Cyberpunk, Matrix, Neon Noir, Vaporwave, entre outros), com opção de imagem de fundo personalizada em Ajustes → Aparência (escolher uma foto do aparelho e remover quando quiser).
- PWA instalável com funcionamento offline (service worker) e suporte a Media Session no Android (notificação e controles na tela de bloqueio).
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
├── src/vendor/             # entradas dos bundles (music-metadata e Capacitor)
├── www/                    # aplicação web (PWA)
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── sw.js
│   ├── css/                # app.css e themes.css
│   ├── icons/              # ícones PWA
│   └── js/                 # app.js, player.js, store.js, media.js, db.js, etc.
└── android/                # projeto Android gerado pelo Capacitor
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

- Áudio e capas: IndexedDB `vynl-mobile` (stores `audio` e `covers`).
- Biblioteca, playlists, curtidas, histórico, fila e ajustes: `localStorage` na chave `vynl.mobile.v1`.
- Nada é enviado para servidores. Os únicos acessos externos opcionais são as fontes do Google Fonts usadas por alguns temas; sem internet o app cai nas fontes locais de fallback.
- Para apagar tudo, use **Ajustes → Apagar biblioteca**. Isso remove músicas, capas, playlists e histórico do aparelho.

## Limitações

- Os recursos de YouTube/YouTube Music do projeto original não fazem parte do app standalone, pois dependem de PHP, `yt-dlp` e `ffmpeg` no servidor. Eles continuam disponíveis na versão web original do Vynl.
- A importação lê os arquivos escolhidos pelo seletor de arquivos do sistema; o app não varre pastas do aparelho sozinho.
- O APK gerado por `npm run apk` é debug (assinado com chave de debug). Para distribuir, gere um release assinado no Android Studio.

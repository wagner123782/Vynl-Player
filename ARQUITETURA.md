# Minhas Músicas — biblioteca pessoal

Não é um clone do Spotify: é um lugar **seu** para colocar, organizar e ouvir as suas músicas. Sem contas, artistas ou playlists de terceiros.

```
Navegador ─▶ public/index.php (Router)
                ├─▶ HomeController ─────▶ biblioteca/busca/favoritas/gêneros
                ├─▶ MusicController ────▶ upload, editar, favoritar, excluir, sincronizar
                ├─▶ YoutubeController ──▶ buscar no YouTube, baixar MP3 (yt-dlp)
                │        │
                │        ├─▶ Services/Metadata (ffprobe/ffmpeg: tags, duração, capa embutida)
                │        ├─▶ Services/Youtube (yt-dlp: busca, info, download, mix/relacionados)
                │        └─▶ Models/Music ─▶ SQLite (database/biblioteca.sqlite)
                ├─▶ YtmusicController ─▶ YouTube Music interno (player, fila, rádio, playlists, curtidas)
                │        ├─▶ Services/Youtube (mix/relacionados com cache)
                │        └─▶ Models/Ytmusic ─▶ SQLite (tabelas ytm_*)
                └─▶ Views (sidebar + player fixo com <audio>)
Arquivos de áudio ─▶ public/musics/    Capas ─▶ public/covers/
```

## Como colocar suas músicas (3 jeitos)
1. **Pela tela**: `⬆ Enviar música` (`/upload`) — arrastar e soltar ou escolher o arquivo. Título/artista/álbum/gênero/duração/capa são lidos do arquivo; você pode sobrescrever nos campos.
2. **YouTube**: `⬇ YouTube` na sidebar (`/youtube`) — busque por nome ou cole o link de um vídeo (`watch`, `youtu.be`, Shorts, `music.youtube.com`). Clicar na miniatura/título (ou no ▶) abre **Assistir** (`/youtube/watch/{id}`): player embutido do YouTube na própria página (estilo YouTube Music), com **Baixar MP3** ali mesmo, descrição, copiar link e lista **A seguir** de relacionados (assistir ou baixar). O **Baixar MP3** (da busca ou do Assistir) usa o `yt-dlp` para salvar o áudio em `public/musics/` (MP3 com metadados e capa embutida) e cadastrar na biblioteca, já com título/artista/duração/capa. O mesmo vídeo não baixa duas vezes: a busca/o Assistir mostram **Na biblioteca** e o download redireciona para a música existente. Requer `yt-dlp` + `ffmpeg` instalados (`pipx install yt-dlp`).
3. **Jogando na pasta**: copie `.mp3/.wav/.ogg/.m4a` para `public/musics/` e clique em **🔄 Sincronizar pasta** (`POST /sync`) — o que ainda não está no banco é importado.

Formatos: áudio até 100 MB · capa (opcional) até 5 MB. Enviar/excluir apaga também o arquivo do disco.

## Banco — tabela única `musics` (`database/schema.sql`)
`id, title, artist, album, genre, file_path, original_name, cover, duration, favorite, youtube_id, created_at` (`youtube_id` = ID do vídeo de origem, `''` para envio local; a coluna é criada automaticamente em bancos antigos)

## Rotas
| Método | Rota | Função |
|---|---|---|
| GET | `/` | Biblioteca (+ `?q=`, `?genre=`, `?fav=1`) |
| GET/POST | `/upload` | Formulário / recebe o áudio |
| POST | `/sync` | Importa arquivos de `public/musics/` |
| GET | `/youtube?q=` | Buscar no YouTube (ou resolver um link colado) |
| GET | `/youtube/watch/{id}?autoplay=1&q=` | Assistir aqui (player embutido) + baixar MP3 + relacionados |
| POST | `/youtube/download` | Baixa o MP3 do vídeo e cadastra na biblioteca (aceita `return=/youtube/watch/...` p/ voltar em caso de erro; `playlist=` idem) |
| GET | `/youtube?playlist=LINK` | Carrega uma playlist (link `list=…` ou ID): faixas + baixar uma por uma ou a playlist toda |
| POST | `/youtube/download-playlist` | Baixa as faixas da playlist (`limit` = primeiras N; pula já baixadas; álbum = nome da playlist) |
| GET | `/music/{id}` | Ver/editar uma música |
| POST | `/music/{id}/update` · `/favorite` · `/delete` | Salvar · estrela · excluir |
| GET | `/ytmusic` | YouTube Music interno (home, buscas recentes e atalhos) |
| GET | `/ytmusic/search?q=` · `/ytmusic/watch/{id}` | Busca e página de faixa com player embutido |
| GET | `/ytmusic/playlist/{id}` · `/ytmusic/playlists` · `/ytmusic/p/{id}` | Playlists do YouTube e playlists próprias |
| GET | `/ytmusic/likes` · `/ytmusic/history` | Curtidas e histórico de reprodução |
| GET | `/ytmusic/api/radio/{id}` | Mix/rádio automática via `yt-dlp` (cache de 6h) |
| POST | `/ytmusic/playlist/{id}/save` · `/ytmusic/playlists` · `/ytmusic/p/{id}/rename` · `/ytmusic/p/{id}/delete` | Salvar playlist do YouTube · criar/renomear/excluir playlist própria |
| POST | `/ytmusic/api/like` · `/ytmusic/api/played` | Curtir/descurtir faixa · registrar reprodução |
| POST | `/ytmusic/api/playlist/new` · `/ytmusic/api/playlist/{id}/add` · `/ytmusic/api/playlist/{id}/remove` · `/ytmusic/api/queue-playlist` | Criar playlist com faixa · adicionar/remover faixa · salvar fila atual |

## Rodar
```bash
php database/seed.php   # cria o banco e importa o que já está em public/musics/
php -S localhost:8000 -t public public/index.php
```

## Estrutura
| Pasta | Conteúdo |
|---|---|
| `public/` | `index.php`, CSS/JS, `musics/` (áudios), `covers/` (capas) |
| `src/Core/` | `Database`, `Router`, `Controller` |
| `src/Models/Music.php` | CRUD + filtros + estatísticas |
| `src/Models/Ytmusic.php` | Playlists, curtidas, histórico, reproduções e cache de mixes |
| `src/Controllers/` | `HomeController`, `MusicController`, `YoutubeController`, `YtmusicController` |
| `src/Services/Metadata.php` | tags/duração (ffprobe), capa (ffmpeg), slug do nome |
| `src/Services/Youtube.php` | busca/info/download e mix do YouTube via `yt-dlp` (sem shell, args em array) |
| `src/Views/` | `layouts/`, `home.php`, `upload.php`, `music/edit.php`, `youtube/`, `ytmusic/` |
| `database/` | `schema.sql`, `seed.php`, `biblioteca.sqlite` (inclui tabelas `ytm_*`) |

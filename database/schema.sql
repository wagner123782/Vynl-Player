-- Biblioteca pessoal de músicas — SQLite (tabela única, sem usuários/artistas do Spotify)

CREATE TABLE musics (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    title          TEXT NOT NULL,
    artist         TEXT NOT NULL DEFAULT '',
    album          TEXT NOT NULL DEFAULT '',
    genre          TEXT NOT NULL DEFAULT '',
    file_path      TEXT NOT NULL UNIQUE,   -- ex: musics/minha-musica-a1b2c3.mp3 (relativo a public/)
    original_name  TEXT NOT NULL DEFAULT '',-- nome do arquivo enviado
    cover          TEXT NOT NULL DEFAULT '',-- ex: covers/capa-a1b2c3.jpg (vazio = sem capa)
    duration       INTEGER NOT NULL DEFAULT 0, -- segundos (0 = desconhecida)
    favorite       INTEGER NOT NULL DEFAULT 0,
    youtube_id     TEXT NOT NULL DEFAULT '',-- ID do vídeo de origem ('' = envio local/pasta)
    created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

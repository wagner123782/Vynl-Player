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

-- Preferências visuais: tema e fundo personalizado
CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
);

-- Módulo YouTube Music interno (também criado automaticamente pelo model Ytmusic)
CREATE TABLE IF NOT EXISTS ytm_tracks (
    video_id    TEXT PRIMARY KEY,
    title       TEXT NOT NULL DEFAULT '',
    artist      TEXT NOT NULL DEFAULT '',
    duration    INTEGER NOT NULL DEFAULT 0,
    thumbnail   TEXT NOT NULL DEFAULT '',
    views       INTEGER NOT NULL DEFAULT 0,
    likes       INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    updated_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ytm_playlists (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ytm_playlist_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    playlist_id INTEGER NOT NULL REFERENCES ytm_playlists(id) ON DELETE CASCADE,
    video_id    TEXT NOT NULL,
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (playlist_id, video_id)
);

CREATE TABLE IF NOT EXISTS ytm_likes (
    video_id   TEXT PRIMARY KEY,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ytm_history (
    video_id   TEXT PRIMARY KEY,
    played_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    play_count INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS ytm_mixes (
    video_id    TEXT PRIMARY KEY,
    tracks_json TEXT NOT NULL,
    fetched_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

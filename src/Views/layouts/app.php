<?php
require_once dirname(__DIR__, 2) . '/Support/themes.php';
require_once dirname(__DIR__, 2) . '/Support/floats.php';

$currentPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$activeGenre = trim((string) ($_GET['genre'] ?? ''));
$favActive = !empty($_GET['fav']);
$searchValue = (string) ($_GET['q'] ?? '');
$uploadActive = $currentPath === '/upload';
$youtubeActive = str_starts_with($currentPath, '/youtube');
$ytmusicActive = str_starts_with($currentPath, '/ytmusic');
$libraryActive = $currentPath === '/' && !$favActive;
$settingsActive = $currentPath === '/settings';

$vynlAppearance = vynl_appearance($appSettings ?? []);
$vynlHtmlAttrs = '';
if ($vynlAppearance['theme'] !== 'default') {
    $vynlHtmlAttrs .= ' data-theme="' . htmlspecialchars($vynlAppearance['theme']) . '"';
}
if ($vynlAppearance['background_url'] !== '') {
    $vynlHtmlAttrs .= ' class="has-custom-bg" style="--custom-bg-image: url(\''
        . htmlspecialchars($vynlAppearance['background_url'])
        . '\'); --custom-bg-veil: ' . $vynlAppearance['veil'] . '%"';
}
?>
<!DOCTYPE html>
<html lang="pt-BR"<?= $vynlHtmlAttrs ?>>

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title><?= htmlspecialchars($title ?? 'Vynl') ?> · Vynl</title>

    <?php require __DIR__ . '/_theme-init.php'; ?>

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">

    <link rel="stylesheet" href="/css/app.css">
    <link rel="stylesheet" href="/css/themes.css">
    <link rel="stylesheet" href="/css/settings.css">
</head>

<body>
    <aside class="sidebar">
        <a class="brand" href="/">
            <img src="logo/logo.png" alt="">
        </a>

        <nav class="nav" aria-label="Navegação principal">
            <a href="/" class="<?= $libraryActive ? 'is-active' : '' ?>"><?= icon('disc', 18) ?> Biblioteca</a>
            <a href="/?fav=1" class="<?= $favActive ? 'is-active' : '' ?>"><?= icon('heart', 18) ?> Favoritas</a>
            <a class="nav-upload <?= $uploadActive ? 'is-active' : '' ?>" href="/upload"><?= icon('plus', 18) ?>
                Enviar</a>
            <a href="/youtube" class="<?= $youtubeActive ? 'is-active' : '' ?>"><?= icon('download', 18) ?> YouTube</a>
            <a href="/ytmusic" class="<?= $ytmusicActive ? 'is-active' : '' ?>"><?= icon('video', 18) ?> YouTube Music</a>
            <a href="/settings" class="<?= $settingsActive ? 'is-active' : '' ?>"><?= icon('settings', 18) ?> Configurações</a>
        </nav>

        <?php if ($genres): ?>
        <section class="side-genres">
            <h3 class="side-title">Gêneros</h3>
            <nav class="nav genre-nav" aria-label="Gêneros">
                <?php foreach ($genres as $g): ?>
                <a href="/?genre=<?= urlencode($g) ?>" class="<?= $activeGenre === $g ? 'is-active' : '' ?>">
                    <span class="dot"></span><?= htmlspecialchars($g) ?>
                </a>
                <?php endforeach; ?>
            </nav>
        </section>
        <?php endif; ?>

        <div class="sidebar-foot">
            <form method="post" action="/sync">
                <button class="sync-btn" type="submit" title="Importa arquivos colocados em public/musics/">
                    <?= icon('refresh', 16) ?> Sincronizar pasta
                </button>
            </form>
        </div>
    </aside>

    <div class="main-wrap">
        <header class="topbar">
            <form class="search" method="get" action="/" role="search">
                <span class="search-icon"><?= icon('search', 17) ?></span>
                <input type="search" name="q" placeholder="Buscar por título, artista, álbum ou gênero"
                    value="<?= htmlspecialchars($searchValue) ?>" aria-label="Buscar" autocomplete="off">
                <?php if ($activeGenre !== ''): ?>
                <input type="hidden" name="genre" value="<?= htmlspecialchars($activeGenre) ?>">
                <?php endif; ?>
                <?php if ($favActive): ?>
                <input type="hidden" name="fav" value="1">
                <?php endif; ?>
            </form>
            <?php require __DIR__ . '/_theme-picker.php'; ?>
        </header>

        <main class="content">
            <?php if (!empty($_GET['ok'])): ?>
            <div class="flash ok" role="status">
                <?= icon('check', 16) ?><span><?= htmlspecialchars($_GET['ok']) ?></span></div>
            <?php endif; ?>
            <?php if (!empty($_GET['erro'])): ?>
            <div class="flash erro" role="alert">
                <?= icon('alert', 16) ?><span><?= htmlspecialchars($_GET['erro']) ?></span></div>
            <?php endif; ?>

            <?= $content ?>
        </main>
    </div>

    <div class="queue-panel" id="queue-panel" hidden role="dialog" aria-label="Fila de reprodução">
        <div class="queue-head">
            <strong>Fila</strong>
            <span class="queue-count" id="queue-count"></span>
            <button class="icon-btn" id="queue-close" type="button"
                aria-label="Fechar fila"><?= icon('x', 16) ?></button>
        </div>
        <ol class="queue-list" id="queue-list"></ol>
    </div>

    <footer class="player" id="player" data-mode="compact">

        <!-- ========== MODO COMPACTO ========== -->
        <div class="player-compact">

            <!-- Botão de expandir (canto superior direito da barra compacta) -->
            <button class="icon-btn player-expand-btn" id="player-expand" type="button" aria-label="Expandir player"
                title="Expandir">
                |[]|
            </button>

            <!-- Faixa atual: capa + título + artista + favorito -->
            <div class="player-track">
                <div class="player-cover">
                    <span class="player-cover-ph"><?= icon('music', 20) ?></span>
                    <img id="player-cover-img" alt="" hidden>
                </div>
                <div class="player-meta">
                    <strong id="now-title">Nada tocando</strong>
                    <span id="now-artist">Escolha uma música da biblioteca</span>
                </div>
                <button class="icon-btn player-fav" id="player-fav" type="button" aria-label="Adicionar às favoritas"
                    hidden>
                    <?= icon('heart', 17) ?>
                </button>
            </div>

            <!-- Controles + progresso -->
            <div class="player-center">
                <div class="player-controls">
                    <button class="icon-btn" id="btn-shuffle" type="button" aria-label="Aleatório" aria-pressed="false"
                        title="Aleatório">
                        <?= icon('shuffle', 17) ?>
                    </button>
                    <button class="icon-btn" id="prev" type="button" aria-label="Faixa anterior">
                        <?= icon('skip-back', 19) ?>
                    </button>
                    <button class="player-btn" id="play-pause" type="button" aria-label="Tocar">
                        <?= icon('play', 18) ?><?= icon('pause', 18) ?>
                    </button>
                    <button class="icon-btn" id="next" type="button" aria-label="Próxima faixa">
                        <?= icon('skip-forward', 19) ?>
                    </button>
                    <button class="icon-btn mode-btn" id="btn-repeat" type="button" aria-label="Repetir: desligado"
                        title="Repetir: desligado">
                        <?= icon('repeat', 17) ?>
                        <span class="mode-badge" hidden>1</span>
                    </button>
                </div>

                <div class="player-progress">
                    <span id="time-current">0:00</span>
                    <input class="slider" type="range" id="progress" min="0" max="100" step="0.1" value="0"
                        aria-label="Progresso da música">
                    <span id="time-total" title="Alternar tempo restante">0:00</span>
                </div>
            </div>

            <!-- Fila + volume -->
            <div class="player-right">
                <button class="icon-btn" id="btn-queue" type="button" aria-label="Mostrar fila" aria-expanded="false"
                    title="Fila de reprodução">
                    <?= icon('list', 18) ?>
                </button>
                <button class="icon-btn" id="mute" type="button" aria-label="Silenciar">
                    <?= icon('volume', 18) ?><?= icon('volume-off', 18) ?>
                </button>
                <input class="slider" type="range" id="volume" min="0" max="1" step="0.01" value="0.8"
                    aria-label="Volume">
            </div>

        </div>

        <!-- ========== MODO EXPANDIDO (TELA CHEIA) ========== -->
        <div class="player-full" hidden>

            <!-- Botão de recolher (canto superior direito) -->
            <button class="icon-btn player-collapse-btn" id="player-collapse" type="button" aria-label="Recolher player"
                title="Recolher">
                X
            </button>

            <!-- Capa grande -->
            <div class="player-full-cover">
                <span class="player-cover-ph"><?= icon('music', 48) ?></span>
                <img id="player-full-cover-img" alt="" hidden>
            </div>

            <!-- Título + artista -->
            <div class="player-full-meta">
                <strong id="now-title-full">Nada tocando</strong>
                <span id="now-artist-full">Escolha uma música da biblioteca</span>
            </div>

            <!-- Progresso -->
            <div class="player-full-progress">
                <span id="time-current-full">0:00</span>
                <input class="slider" type="range" id="progress-full" min="0" max="100" step="0.1" value="0"
                    aria-label="Progresso da música">
                <span id="time-total-full">0:00</span>
            </div>

            <!-- Controles grandes -->
            <div class="player-full-controls">
                <button class="icon-btn" id="btn-shuffle-full" type="button" aria-label="Aleatório"
                    aria-pressed="false">
                    <?= icon('shuffle', 20) ?>
                </button>
                <button class="icon-btn" id="prev-full" type="button" aria-label="Faixa anterior">
                    <?= icon('skip-back', 24) ?>
                </button>
                <button class="player-btn player-btn-lg" id="play-pause-full" type="button" aria-label="Tocar">
                    <?= icon('play', 26) ?><?= icon('pause', 26) ?>
                </button>
                <button class="icon-btn" id="next-full" type="button" aria-label="Próxima faixa">
                    <?= icon('skip-forward', 24) ?>
                </button>
                <button class="icon-btn mode-btn" id="btn-repeat-full" type="button" aria-label="Repetir: desligado">
                    <?= icon('repeat', 20) ?>
                    <span class="mode-badge" hidden>1</span>
                </button>
            </div>

            <!-- Volume -->
            <div class="player-full-volume">
                <button class="icon-btn" id="mute-full" type="button" aria-label="Silenciar">
                    <?= icon('volume', 18) ?><?= icon('volume-off', 18) ?>
                </button>
                <input class="slider" type="range" id="volume-full" min="0" max="1" step="0.01" value="0.8"
                    aria-label="Volume">
            </div>

        </div>

        <audio id="audio" preload="metadata"></audio>
    </footer>

    <script src="/js/app.js"></script>
    <script src="/js/player.js"></script>
    <script src="/js/theme.js"></script>
    <?php require __DIR__ . '/_floats.php'; ?>
</body>

</html>
<?php
require_once dirname(__DIR__, 2) . '/Support/themes.php';
require_once dirname(__DIR__, 2) . '/Support/floats.php';

$path = $ytmCurrentPath ?? '/ytmusic';
$isHome = $path === '/ytmusic' || $path === '/ytmusic/';
$isSearch = $path === '/ytmusic/search';
$isLikes = $path === '/ytmusic/likes';
$isHistory = $path === '/ytmusic/history';
$isPlaylists = $path === '/ytmusic/playlists' || str_starts_with($path, '/ytmusic/p/');
$headerQuery = $isSearch ? (string) ($_GET['q'] ?? '') : '';
$sidebarPlaylists = $ytmPlaylists ?? [];
$likedCount = (int) ($ytmLikedCount ?? 0);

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
    <title><?= htmlspecialchars($title ?? 'YouTube Music') ?> · YouTube Music · Vynl</title>
    <?php require __DIR__ . '/_theme-init.php'; ?>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="/css/app.css">
    <link rel="stylesheet" href="/css/ytmusic.css">
    <link rel="stylesheet" href="/css/themes.css">
    <link rel="stylesheet" href="/css/settings.css">
</head>

<body class="ytm-body">
    <div class="ytm-app" id="ytm-app">
        <aside class="ytm-sidebar" id="ytm-sidebar" aria-label="Navegação do YouTube Music">
            <a class="ytm-brand" href="/ytmusic" data-ytm-nav>
                <img src="/logo/logo.png" alt="">
                <span class="ytm-brand-text">
                    <strong>Vynl</strong>
                    <small>YouTube Music</small>
                </span>
            </a>

            <nav class="ytm-nav" aria-label="Seções">
                <a href="/ytmusic" data-ytm-nav class="<?= $isHome ? 'is-active' : '' ?>">
                    <?= icon('home', 18) ?><span>Início</span>
                </a>
                <a href="/ytmusic/search" data-ytm-nav class="<?= $isSearch ? 'is-active' : '' ?>">
                    <?= icon('search', 18) ?><span>Buscar</span>
                </a>
                <a href="/ytmusic/likes" data-ytm-nav class="<?= $isLikes ? 'is-active' : '' ?>">
                    <?= icon('heart', 18) ?><span>Curtidas</span>
                    <?php if ($likedCount > 0): ?><span class="ytm-nav-count"><?= $likedCount ?></span><?php endif; ?>
                </a>
                <a href="/ytmusic/history" data-ytm-nav class="<?= $isHistory ? 'is-active' : '' ?>">
                    <?= icon('clock', 18) ?><span>Histórico</span>
                </a>
            </nav>

            <section class="ytm-side-playlists">
                <div class="ytm-side-head">
                    <h3>Playlists</h3>
                    <a href="/ytmusic/playlists" data-ytm-nav class="<?= $isPlaylists ? 'is-active' : '' ?>"
                       title="Ver todas e criar playlist" aria-label="Ver todas e criar playlist">
                        <?= icon('plus', 16) ?>
                    </a>
                </div>
                <ul class="ytm-side-list" id="ytm-side-playlists">
                    <?php if ($sidebarPlaylists): ?>
                        <?php foreach ($sidebarPlaylists as $pl): ?>
                            <?php $plActive = $path === '/ytmusic/p/' . (int) $pl['id']; ?>
                            <li>
                                <a href="/ytmusic/p/<?= (int) $pl['id'] ?>" data-ytm-nav
                                   class="<?= $plActive ? 'is-active' : '' ?>">
                                    <?= icon('list', 15) ?><span><?= htmlspecialchars($pl['name']) ?></span>
                                </a>
                            </li>
                        <?php endforeach; ?>
                    <?php else: ?>
                        <li class="ytm-side-empty">Nenhuma playlist ainda</li>
                    <?php endif; ?>
                </ul>
            </section>

            <div class="ytm-side-foot">
                <a href="/" class="ytm-back" title="Voltar para a biblioteca local">
                    <?= icon('disc', 16) ?> Biblioteca local
                </a>
                <a href="/youtube" class="ytm-back" title="Buscar e baixar MP3 do YouTube">
                    <?= icon('download', 16) ?> Baixar MP3
                </a>
                <a href="/settings" class="ytm-back" title="Configurações de tema e fundo">
                    <?= icon('settings', 16) ?> Configurações
                </a>
            </div>
        </aside>
        <div class="ytm-backdrop" id="ytm-backdrop" hidden></div>

        <div class="ytm-main">
            <header class="ytm-topbar">
                <button class="icon-btn ytm-menu-btn" id="ytm-menu-btn" type="button"
                        aria-label="Abrir menu" aria-controls="ytm-sidebar" aria-expanded="false">
                    <?= icon('menu', 20) ?>
                </button>
                <form class="ytm-search" method="get" action="/ytmusic/search" data-ytm-search role="search">
                    <span class="ytm-search-icon"><?= icon('search', 17) ?></span>
                    <input type="search" name="q" placeholder="Buscar músicas, artistas, vídeos ou colar link…"
                           value="<?= htmlspecialchars($headerQuery) ?>" aria-label="Buscar no YouTube Music"
                           autocomplete="off">
                    <button class="btn" type="submit"><?= icon('search', 15) ?><span class="ytm-search-btn-label">Buscar</span></button>
                </form>
                <?php require __DIR__ . '/_theme-picker.php'; ?>
                <span class="ytm-topbar-badge" title="Player interno do YouTube">YouTube Music interno</span>
            </header>

            <main class="ytm-content" id="ytm-scroll">
                <div class="ytm-flashes">
                    <?php if (!empty($_GET['ok'])): ?>
                        <div class="flash ok" role="status">
                            <?= icon('check', 16) ?><span><?= htmlspecialchars((string) $_GET['ok']) ?></span>
                        </div>
                    <?php endif; ?>
                    <?php if (!empty($_GET['erro'])): ?>
                        <div class="flash erro" role="alert">
                            <?= icon('alert', 16) ?><span><?= htmlspecialchars((string) $_GET['erro']) ?></span>
                        </div>
                    <?php endif; ?>
                </div>
                <div class="ytm-view" id="ytm-view">
                    <?= $content ?? '' ?>
                </div>
            </main>
        </div>

        <!-- Fila de reprodução -->
        <aside class="ytm-queue-panel" id="ytm-queue-panel" hidden aria-label="Fila de reprodução">
            <div class="ytm-queue-head">
                <div>
                    <strong>Fila</strong>
                    <span class="ytm-queue-count" id="ytm-queue-count"></span>
                </div>
                <button class="icon-btn" id="ytm-queue-close" type="button" aria-label="Fechar fila">
                    <?= icon('x', 16) ?>
                </button>
            </div>
            <div class="ytm-queue-tools">
                <label class="ytm-radio-toggle" title="Ao terminar a fila, busca um mix e continua tocando">
                    <input type="checkbox" id="ytm-radio-toggle" checked>
                    <span><?= icon('radio', 14) ?> Rádio automática ao fim</span>
                </label>
                <div class="ytm-queue-btns">
                    <button class="btn-ghost ytm-small-btn" id="ytm-queue-save" type="button"
                            title="Salvar a fila atual como playlist">
                        <?= icon('plus', 14) ?> Salvar playlist
                    </button>
                    <button class="btn-ghost ytm-small-btn" id="ytm-queue-clear" type="button" title="Esvaziar a fila">
                        <?= icon('trash', 14) ?> Limpar
                    </button>
                </div>
            </div>
            <ol class="ytm-queue-list" id="ytm-queue-list"></ol>
        </aside>

        <!-- Dock de vídeo (iframe do YouTube sempre montado; visível ao alternar) -->
        <div class="ytm-dock" id="ytm-dock" aria-label="Vídeo do YouTube">
            <div class="ytm-dock-head">
                <span class="ytm-dock-title" id="ytm-dock-title">Vídeo</span>
                <button class="icon-btn" id="ytm-dock-close" type="button" aria-label="Ocultar vídeo" title="Ocultar vídeo">
                    <?= icon('x', 15) ?>
                </button>
            </div>
            <div class="ytm-dock-frame">
                <div id="ytm-yt-player"></div>
            </div>
        </div>

        <!-- Player fixo -->
        <footer class="ytm-player" id="ytm-player" aria-label="Player do YouTube Music">
            <div class="ytm-player-left">
                <div class="ytm-player-art">
                    <span class="ytm-player-art-ph" id="ytm-now-cover-ph"><?= icon('music', 20) ?></span>
                    <img id="ytm-now-cover" alt="" hidden>
                </div>
                <div class="ytm-player-meta">
                    <strong id="ytm-now-title">Nada tocando</strong>
                    <span id="ytm-now-artist">Escolha uma música para ouvir</span>
                </div>
                <button class="icon-btn ytm-player-like" id="ytm-like-current" type="button"
                        aria-label="Curtir música" title="Curtir música" hidden>
                    <?= icon('heart', 17) ?>
                </button>
                <button class="icon-btn" id="ytm-add-current" type="button"
                        aria-label="Adicionar à playlist" title="Adicionar à playlist" hidden>
                    <?= icon('plus', 17) ?>
                </button>
            </div>

            <div class="ytm-player-center">
                <div class="ytm-player-controls">
                    <button class="icon-btn" id="ytm-shuffle" type="button" aria-label="Aleatório"
                            aria-pressed="false" title="Aleatório">
                        <?= icon('shuffle', 17) ?>
                    </button>
                    <button class="icon-btn" id="ytm-prev" type="button" aria-label="Anterior" title="Anterior">
                        <?= icon('skip-back', 19) ?>
                    </button>
                    <button class="ytm-play-btn" id="ytm-play" type="button" aria-label="Tocar" title="Tocar">
                        <?= icon('play', 18) ?><?= icon('pause', 18) ?>
                    </button>
                    <button class="icon-btn" id="ytm-next" type="button" aria-label="Próxima" title="Próxima">
                        <?= icon('skip-forward', 19) ?>
                    </button>
                    <button class="icon-btn ytm-repeat" id="ytm-repeat" type="button"
                            aria-label="Repetir: desligado" title="Repetir: desligado">
                        <?= icon('repeat', 17) ?>
                        <span class="mode-badge" hidden>1</span>
                    </button>
                </div>
                <div class="ytm-player-progress">
                    <span id="ytm-current-time">0:00</span>
                    <input class="slider" type="range" id="ytm-progress" min="0" max="100" step="0.1" value="0"
                           aria-label="Progresso do vídeo">
                    <span id="ytm-duration">0:00</span>
                </div>
            </div>

            <div class="ytm-player-right">
                <button class="icon-btn" id="ytm-video-toggle" type="button" aria-label="Mostrar vídeo"
                        aria-pressed="false" title="Mostrar/ocultar vídeo">
                    <?= icon('video', 18) ?>
                </button>
                <button class="icon-btn" id="ytm-queue-toggle" type="button" aria-label="Mostrar fila"
                        aria-expanded="false" title="Fila de reprodução">
                    <?= icon('list', 18) ?>
                </button>
                <button class="icon-btn" id="ytm-mute" type="button" aria-label="Silenciar" title="Silenciar">
                    <?= icon('volume', 18) ?><?= icon('volume-off', 18) ?>
                </button>
                <input class="slider" type="range" id="ytm-volume" min="0" max="100" step="1" value="80"
                       aria-label="Volume">
            </div>
        </footer>

        <div class="ytm-toast" id="ytm-toast" role="status" aria-live="polite"></div>

        <dialog class="ytm-dialog" id="ytm-add-dialog">
            <div class="ytm-dialog-head">
                <div>
                    <h2>Adicionar à playlist</h2>
                    <p class="sub" id="ytm-dialog-track"></p>
                </div>
                <button class="icon-btn" type="button" data-ytm-dialog-close aria-label="Fechar">
                    <?= icon('x', 16) ?>
                </button>
            </div>
            <div class="ytm-dialog-playlists" id="ytm-dialog-playlists"></div>
            <form class="ytm-dialog-new" id="ytm-add-new-form">
                <input class="input" id="ytm-add-new-name" type="text" maxlength="80" required
                       placeholder="Nova playlist…" aria-label="Nome da nova playlist">
                <button class="btn" type="submit"><?= icon('plus', 15) ?> Criar e adicionar</button>
            </form>
        </dialog>

        <dialog class="ytm-dialog" id="ytm-save-dialog">
            <form class="ytm-dialog-form" id="ytm-save-form">
                <div class="ytm-dialog-head">
                    <div>
                        <h2>Salvar fila como playlist</h2>
                        <p class="sub">A fila atual (<span id="ytm-save-count"></span>) vira uma playlist da sua biblioteca.</p>
                    </div>
                    <button class="icon-btn" type="button" data-ytm-dialog-close aria-label="Fechar">
                        <?= icon('x', 16) ?>
                    </button>
                </div>
                <div class="ytm-dialog-new">
                    <input class="input" id="ytm-save-name" type="text" maxlength="80" required
                           placeholder="Nome da playlist" aria-label="Nome da playlist">
                    <button class="btn" type="submit"><?= icon('check', 15) ?> Salvar playlist</button>
                </div>
            </form>
        </dialog>

        <script type="application/json" id="ytm-data"><?= json_encode([
            'playlists' => array_map(
                fn(array $pl): array => ['id' => (int) $pl['id'], 'name' => (string) $pl['name']],
                $sidebarPlaylists
            ),
            'likedIds' => array_values($ytmLikedIds ?? []),
            'likedCount' => $likedCount,
        ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?></script>
    </div>
    <script src="/js/ytmusic.js"></script>
    <script src="/js/theme.js"></script>
    <?php require __DIR__ . '/_floats.php'; ?>
</body>

</html>

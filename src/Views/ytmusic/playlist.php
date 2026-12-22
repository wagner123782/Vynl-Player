<?php
require_once __DIR__ . '/_helpers.php';

$extId = (string) ($playlist['id'] ?? $playlistId);
$plTitle = (string) ($playlist['title'] ?? 'Playlist do YouTube');
$plArtist = (string) ($playlist['artist'] ?? '');
$firstCover = $tracks !== [] ? ytm_thumb((string) $tracks[0]['id'], 'hqdefault') : '';
?>
<div class="ytm-page">
  <div class="page-head">
    <div>
      <h1>Playlist do YouTube</h1>
      <p class="sub">Carregada pelo link — toque aqui mesmo, salve na sua biblioteca do YouTube Music ou abra no YouTube.</p>
    </div>
    <a class="btn-ghost" href="/ytmusic/search" data-ytm-nav><?= icon('arrow-left', 16) ?> Buscar</a>
  </div>

  <?php if (!empty($error)): ?>
    <div class="flash erro" role="alert" style="cursor:default">
      <?= icon('alert', 16) ?><span><?= htmlspecialchars($error) ?></span>
    </div>
  <?php endif; ?>

  <?php if ($playlist !== null): ?>
    <div class="ytm-pl-hero">
      <div class="ytm-pl-hero-cover">
        <?php if ($firstCover !== ''): ?>
          <img src="<?= htmlspecialchars($firstCover) ?>" alt=""
               onerror="this.onerror=null;this.src='<?= htmlspecialchars(ytm_thumb((string) $tracks[0]['id'])) ?>'">
        <?php else: ?>
          <span><?= icon('list', 36) ?></span>
        <?php endif; ?>
      </div>
      <div class="ytm-pl-hero-info">
        <span class="ytm-kicker"><?= icon('list', 13) ?> Playlist pública</span>
        <h1><?= htmlspecialchars($plTitle) ?></h1>
        <p class="sub">
          <?php if ($plArtist !== ''): ?><strong><?= htmlspecialchars($plArtist) ?></strong> · <?php endif; ?>
          <?= (int) $playlist['total'] ?> <?= (int) $playlist['total'] === 1 ? 'vídeo' : 'vídeos' ?> no total
          · <?= count($tracks) ?> carregada(s) aqui
        </p>
        <div class="ytm-pl-actions">
          <?php if ($tracks): ?>
            <button class="btn" type="button" data-ytm-play-list="ytm-ext-playlist"><?= icon('play', 15) ?> Tocar playlist</button>
            <button class="btn-ghost" type="button" data-ytm-shuffle-list="ytm-ext-playlist"><?= icon('shuffle', 15) ?> Aleatório</button>
          <?php endif; ?>
          <form method="post" action="/ytmusic/playlist/<?= htmlspecialchars(rawurlencode($playlistId)) ?>/save" class="ytm-inline-form">
            <input type="hidden" name="name" value="<?= htmlspecialchars($plTitle) ?>">
            <button class="btn-ghost" type="submit" title="Cria uma playlist interna com as faixas carregadas">
              <?= icon('plus', 15) ?> Salvar na minha biblioteca
            </button>
          </form>
          <a class="btn-ghost" href="https://music.youtube.com/playlist?list=<?= htmlspecialchars(rawurlencode((string) $extId)) ?>"
             target="_blank" rel="noopener"><?= icon('external', 15) ?> Abrir no YouTube Music</a>
        </div>
        <p class="help">Até 50 faixas são carregadas por link. “Salvar na minha biblioteca” guarda essas faixas na sua playlist interna.</p>
      </div>
    </div>

    <?php if ($tracks): ?>
      <?php
        $listId = 'ytm-ext-playlist';
        $showViews = false;
        $playlistId = null;
        $tracks = $tracks;
        include __DIR__ . '/_tracks.php';
      ?>
    <?php else: ?>
      <p class="ytm-muted">Essa playlist não tem faixas disponíveis.</p>
    <?php endif; ?>
  <?php else: ?>
    <div class="empty">
      <span class="empty-icon"><?= icon('list', 24) ?></span>
      <h2>Playlist indisponível</h2>
      <p>Confira se o link está completo (<code>youtube.com/playlist?list=…</code>) e se a playlist é pública.</p>
      <a class="btn-ghost" href="/ytmusic/search" data-ytm-nav><?= icon('search', 16) ?> Buscar músicas</a>
    </div>
  <?php endif; ?>
</div>

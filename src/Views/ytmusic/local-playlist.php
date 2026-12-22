<?php
require_once __DIR__ . '/_helpers.php';

$plId = (int) $playlist['id'];
$plName = (string) $playlist['name'];
$count = (int) $playlist['item_count'];
$totalDur = ytm_fmt_total_dur((int) $playlist['total_duration']);
$covers = array_map(fn(array $t): string => (string) $t['id'], array_slice($tracks, 0, 4));
?>
<div class="ytm-page ytm-pl-page" data-ytm-playlist-page data-playlist-id="<?= $plId ?>">
  <div class="ytm-pl-hero">
    <div class="ytm-pl-hero-cover ytm-pl-mosaic" data-covers="<?= count($covers) ?>">
      <?php if ($covers): ?>
        <?php foreach ($covers as $videoId): ?>
          <img src="<?= htmlspecialchars(ytm_thumb($videoId)) ?>" alt="" loading="lazy"
               onerror="this.onerror=null;this.src='<?= htmlspecialchars(ytm_thumb($videoId, 'hqdefault')) ?>'">
        <?php endforeach; ?>
      <?php else: ?>
        <span><?= icon('list', 36) ?></span>
      <?php endif; ?>
    </div>

    <div class="ytm-pl-hero-info">
      <span class="ytm-kicker"><?= icon('list', 13) ?> Playlist</span>
      <h1><?= htmlspecialchars($plName) ?></h1>
      <p class="sub">
        <span data-ytm-pl-count><?= $count ?> <?= $count === 1 ? 'faixa' : 'faixas' ?></span>
        <?php if ($totalDur !== ''): ?> · <?= htmlspecialchars($totalDur) ?><?php endif; ?>
      </p>

      <div class="ytm-pl-actions">
        <?php if ($tracks): ?>
          <button class="btn" type="button" data-ytm-play-list="ytm-local-playlist"><?= icon('play', 15) ?> Tocar tudo</button>
          <button class="btn-ghost" type="button" data-ytm-shuffle-list="ytm-local-playlist"><?= icon('shuffle', 15) ?> Aleatório</button>
        <?php endif; ?>
        <a class="btn-ghost" href="/ytmusic/search" data-ytm-nav><?= icon('plus', 15) ?> Adicionar músicas</a>
      </div>

      <details class="ytm-manage">
        <summary>Renomear ou excluir playlist</summary>
        <form method="post" action="/ytmusic/p/<?= $plId ?>/rename" class="ytm-inline-form">
          <input class="input" type="text" name="name" maxlength="80" required
                 value="<?= htmlspecialchars($plName) ?>" aria-label="Nome da playlist">
          <button class="btn-ghost" type="submit"><?= icon('edit', 15) ?> Renomear</button>
        </form>
        <form method="post" action="/ytmusic/p/<?= $plId ?>/delete" class="ytm-inline-form"
              data-confirm="Excluir a playlist “<?= htmlspecialchars($plName) ?>”? As músicas continuam disponíveis para tocar pelo YouTube.">
          <button class="btn-danger" type="submit"><?= icon('trash', 15) ?> Excluir playlist</button>
        </form>
      </details>
    </div>
  </div>

  <?php if ($tracks): ?>
    <?php
      $listId = 'ytm-local-playlist';
      $showViews = false;
      $playlistId = $plId;
      include __DIR__ . '/_tracks.php';
    ?>
  <?php else: ?>
    <div class="empty">
      <span class="empty-icon"><?= icon('music', 24) ?></span>
      <h2>Playlist vazia</h2>
      <p>Busque uma música e clique no <strong>+</strong> ao lado dela para adicionar aqui. Você também pode salvar a fila atual como playlist.</p>
      <a class="btn" href="/ytmusic/search" data-ytm-nav><?= icon('search', 16) ?> Buscar músicas</a>
    </div>
  <?php endif; ?>
</div>

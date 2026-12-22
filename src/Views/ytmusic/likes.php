<?php
require_once __DIR__ . '/_helpers.php';

$count = count($tracks);
?>
<div class="ytm-page">
  <div class="page-head">
    <div>
      <h1><?= icon('heart', 24) ?> Curtidas</h1>
      <p class="sub">
        <?= $count ?> <?= $count === 1 ? 'música curtida' : 'músicas curtidas' ?> no YouTube Music interno.
      </p>
    </div>
  </div>

  <?php if ($tracks): ?>
    <div class="ytm-toolbar">
      <button class="btn" type="button" data-ytm-play-list="ytm-likes-list"><?= icon('play', 15) ?> Tocar tudo</button>
      <button class="btn-ghost" type="button" data-ytm-shuffle-list="ytm-likes-list"><?= icon('shuffle', 15) ?> Aleatório</button>
    </div>
    <?php
      $listId = 'ytm-likes-list';
      $showViews = true;
      $playlistId = null;
      include __DIR__ . '/_tracks.php';
    ?>
  <?php else: ?>
    <div class="empty">
      <span class="empty-icon"><?= icon('heart', 24) ?></span>
      <h2>Nada curtido ainda</h2>
      <p>Toque no coração de qualquer música (na lista ou no player) para guardar aqui — sem baixar o arquivo.</p>
      <a class="btn" href="/ytmusic/search" data-ytm-nav><?= icon('search', 16) ?> Buscar músicas</a>
    </div>
  <?php endif; ?>
</div>

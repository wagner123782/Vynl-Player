<?php
require_once __DIR__ . '/_helpers.php';

$count = count($tracks);
?>
<div class="ytm-page">
  <div class="page-head">
    <div>
      <h1><?= icon('clock', 24) ?> Histórico</h1>
      <p class="sub">
        <?= $count ?> <?= $count === 1 ? 'música tocada recentemente' : 'músicas tocadas recentemente' ?>. Use para voltar a ouvir ou iniciar uma rádio.
      </p>
    </div>
  </div>

  <?php if ($tracks): ?>
    <div class="ytm-toolbar">
      <button class="btn" type="button" data-ytm-play-list="ytm-history-list"><?= icon('play', 15) ?> Tocar tudo</button>
      <button class="btn-ghost" type="button" data-ytm-shuffle-list="ytm-history-list"><?= icon('shuffle', 15) ?> Aleatório</button>
      <form method="post" action="/ytmusic/history/clear" data-confirm="Limpar todo o histórico de reprodução do YouTube Music?">
        <button class="btn-ghost" type="submit"><?= icon('trash', 15) ?> Limpar histórico</button>
      </form>
    </div>
    <?php
      $listId = 'ytm-history-list';
      $showViews = false;
      $playlistId = null;
      include __DIR__ . '/_tracks.php';
    ?>
  <?php else: ?>
    <div class="empty">
      <span class="empty-icon"><?= icon('clock', 24) ?></span>
      <h2>Nada por aqui ainda</h2>
      <p>Assim que você começar a ouvir, as músicas aparecem aqui na ordem mais recente.</p>
      <a class="btn" href="/ytmusic/search" data-ytm-nav><?= icon('search', 16) ?> Buscar músicas</a>
    </div>
  <?php endif; ?>
</div>

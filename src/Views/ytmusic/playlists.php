<?php
require_once __DIR__ . '/_helpers.php';
?>
<div class="ytm-page">
  <div class="page-head">
    <div>
      <h1>Suas playlists</h1>
      <p class="sub">Playlists próprias para ouvir no YouTube Music interno — sem baixar nada. As músicas continuam vindo do YouTube.</p>
    </div>
  </div>

  <form class="form-card ytm-create-card" method="post" action="/ytmusic/playlists">
    <div>
      <h2 class="card-title">Nova playlist</h2>
      <p class="sub">Dê um nome — depois adicione músicas pela busca, pelo player ou salvando a fila atual.</p>
    </div>
    <div class="ytm-create-row">
      <input class="input" type="text" name="name" maxlength="80" required
             placeholder="Ex.: Rock dos anos 2000" aria-label="Nome da playlist">
      <button class="btn" type="submit"><?= icon('plus', 16) ?> Criar playlist</button>
    </div>
  </form>

  <?php if ($playlists): ?>
    <div class="ytm-pl-grid ytm-pl-grid-all">
      <?php foreach ($playlists as $card): ?>
        <?php include __DIR__ . '/_playlist-card.php'; ?>
      <?php endforeach; ?>
    </div>
  <?php else: ?>
    <div class="empty">
      <span class="empty-icon"><?= icon('list', 24) ?></span>
      <h2>Nenhuma playlist ainda</h2>
      <p>Crie a primeira acima. Depois use o botão <strong>+</strong> nas músicas (ou no player) para adicionar faixas.</p>
      <a class="btn-ghost" href="/ytmusic/search" data-ytm-nav><?= icon('search', 16) ?> Buscar músicas</a>
    </div>
  <?php endif; ?>
</div>

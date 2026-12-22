<?php
require_once __DIR__ . '/_helpers.php';

$quick = ['Rock clássico', 'Pop internacional', 'MPB', 'Hip-hop', 'Eletrônica', 'Indie', 'Sertanejo', 'Metal'];
?>
<div class="ytm-page" data-ytm-search-page data-query="<?= htmlspecialchars($q) ?>">
  <div class="page-head">
    <div>
      <h1><?= $q !== '' ? 'Resultados para “' . htmlspecialchars($q) . '”' : 'Buscar no YouTube Music' ?></h1>
      <p class="sub">
        <?php if ($q !== '' && $results): ?>
          <?= count($results) ?> <?= count($results) === 1 ? 'faixa encontrada' : 'faixas encontradas' ?> — clique para tocar ou use os botões para curtir, salvar em playlist ou assistir ao vídeo.
        <?php elseif ($q !== ''): ?>
          Buscou por “<?= htmlspecialchars($q) ?>”.
        <?php else: ?>
          Pesquise uma música, artista ou cole um link do YouTube. Você pode ouvir em segundo plano ou abrir o vídeo.
        <?php endif; ?>
      </p>
    </div>
  </div>

  <?php if (!empty($error)): ?>
    <div class="flash erro" role="alert" style="cursor:default">
      <?= icon('alert', 16) ?><span><?= htmlspecialchars($error) ?></span>
    </div>
  <?php endif; ?>

  <?php if ($results): ?>
    <div class="ytm-toolbar">
      <button class="btn" type="button" data-ytm-play-list="ytm-search-results"><?= icon('play', 15) ?> Tocar tudo</button>
      <button class="btn-ghost" type="button" data-ytm-shuffle-list="ytm-search-results"><?= icon('shuffle', 15) ?> Aleatório</button>
    </div>
    <?php
      $tracks = $results;
      $listId = 'ytm-search-results';
      $showViews = true;
      $playlistId = null;
      include __DIR__ . '/_tracks.php';
    ?>
  <?php elseif ($q === ''): ?>
    <div class="ytm-search-empty">
      <div class="ytm-search-empty-box">
        <h2>O que você quer ouvir?</h2>
        <p class="sub">Digite o nome de uma música ou artista na busca acima. Também funciona colar um link de vídeo (<code>youtube.com/watch?v=…</code>, <code>youtu.be/…</code>) ou de playlist (<code>youtube.com/playlist?list=…</code>).</p>
        <div class="chips ytm-quick-chips">
          <?php foreach ($quick as $term): ?>
            <a class="chip" href="/ytmusic/search?q=<?= urlencode($term) ?>" data-ytm-nav><?= htmlspecialchars($term) ?></a>
          <?php endforeach; ?>
        </div>
        <div class="ytm-recent" data-ytm-recent-searches hidden></div>
      </div>
    </div>
  <?php else: ?>
    <div class="empty">
      <span class="empty-icon"><?= icon('search', 24) ?></span>
      <h2>Nada encontrado</h2>
      <p>Tente outro nome, o artista junto com o título, ou cole o link direto do vídeo.</p>
      <a class="btn-ghost" href="/ytmusic/search" data-ytm-nav><?= icon('search', 16) ?> Nova busca</a>
    </div>
  <?php endif; ?>
</div>

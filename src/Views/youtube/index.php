<?php
$fmtDur = fn(int $s): string => $s > 0 ? gmdate($s >= 3600 ? 'G:i:s' : 'i:s', $s) : '--:--';
$fmtViews = function (int $v): string {
    if ($v <= 0) return '';
    if ($v >= 1000000) return number_format($v / 1000000, 1, ',', '.') . ' mi';
    if ($v >= 1000) return number_format($v / 1000, 1, ',', '.') . ' mil';
    return (string) $v;
};
?>
<div class="page-head">
  <div>
    <h1>Buscar no YouTube</h1>
    <p class="sub">Pesquise uma música ou cole o link de um vídeo. Ao baixar, o áudio (MP3) entra direto na sua biblioteca, com título, artista, duração e capa.</p>
  </div>
  <a class="btn-ghost" href="/"><?= icon('arrow-left', 16) ?> Biblioteca</a>
</div>

<form class="yt-search" method="get" action="/youtube" role="search">
  <span class="search-icon"><?= icon('search', 17) ?></span>
  <input class="input" type="search" name="q" placeholder="Ex.: Audioslave Like a Stone — ou cole um link do YouTube"
         value="<?= htmlspecialchars($q) ?>" aria-label="Buscar no YouTube" autocomplete="off" autofocus>
  <button class="btn" type="submit"><?= icon('search', 16) ?> Buscar</button>
</form>
<p class="help yt-hint">Cole um link (<code>youtube.com/watch?v=…</code>, <code>youtu.be/…</code>, Shorts) para baixar aquele vídeo direto, sem buscar.</p>

<form class="yt-search" method="get" action="/youtube">
  <span class="search-icon"><?= icon('disc', 17) ?></span>
  <input class="input" type="url" name="playlist" placeholder="Ou cole o link de uma playlist para baixar inteira"
         value="<?= htmlspecialchars($playlistInput ?? '') ?>" aria-label="Link da playlist" autocomplete="off">
  <button class="btn-ghost" type="submit"><?= icon('download', 16) ?> Carregar playlist</button>
</form>
<p class="help yt-hint">Ex.: <code>youtube.com/playlist?list=PL…</code> — você vê as músicas, pode baixar uma por uma ou a playlist toda.</p>

<?php if (!empty($playlist)): ?>
  <?php
  $loadedCount = count($results);
  $alreadyCount = 0;
  foreach ($results as $entry) {
      if (isset($downloaded[$entry['id']])) {
          $alreadyCount++;
      }
  }
  ?>
  <div class="form-card yt-playlist-head">
    <div class="yt-playlist-info">
      <h2><?= htmlspecialchars($playlist['title']) ?></h2>
      <p class="sub">
        <?= htmlspecialchars($playlist['artist'] !== '' ? $playlist['artist'] . ' · ' : '') ?>
        <?= (int) $playlist['total'] ?> <?= (int) $playlist['total'] === 1 ? 'vídeo' : 'vídeos' ?> no total
        · <?= $loadedCount ?> carregada(s) aqui
        <?php if ($alreadyCount > 0): ?>· <?= $alreadyCount ?> já <?= $alreadyCount === 1 ? 'está' : 'estão' ?> na biblioteca<?php endif; ?>
      </p>
    </div>
    <form method="post" action="/youtube/download-playlist" data-yt-download class="yt-playlist-actions">
      <input type="hidden" name="playlist_id" value="<?= htmlspecialchars($playlist['id']) ?>">
      <label class="yt-limit">Baixar primeiras
        <input class="input yt-limit-input" type="number" name="limit" min="1" max="<?= $loadedCount ?>" value="<?= $loadedCount ?>">
      </label>
      <button class="btn" type="submit"><?= icon('download', 16) ?> Baixar playlist inteira</button>
    </form>
    <p class="help">Pode levar vários minutos (uma faixa por vez) — não feche esta página. As músicas entram na biblioteca com o álbum = nome da playlist.</p>
  </div>
<?php endif; ?>

<?php if (!empty($error)): ?>
  <div class="flash erro" role="alert" style="cursor:default"><?= icon('alert', 16) ?><span><?= htmlspecialchars($error) ?></span></div>
<?php endif; ?>

<?php if ($results && ($q !== '' || !empty($playlist))): ?>
  <?php if (!empty($playlist)): ?>
    <p class="yt-count">Músicas da playlist “<?= htmlspecialchars($playlist['title']) ?>”</p>
  <?php else: ?>
    <p class="yt-count"><?= count($results) ?> <?= count($results) === 1 ? 'resultado' : 'resultados' ?> para “<?= htmlspecialchars($q) ?>”</p>
  <?php endif; ?>

  <div class="track-list">
    <?php foreach ($results as $video): ?>
      <?php $inLibrary = $downloaded[$video['id']] ?? null; ?>
      <div class="track yt-track">
        <a href="/youtube/watch/<?= htmlspecialchars($video['id']) ?>?q=<?= urlencode($q) ?>" aria-label="Assistir <?= htmlspecialchars($video['title']) ?>">
          <img class="yt-thumb" src="<?= htmlspecialchars($video['thumbnail']) ?>" alt="" loading="lazy"
               onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/<?= htmlspecialchars($video['id']) ?>/hqdefault.jpg'">
        </a>
        <div class="track-main yt-main">
          <div class="track-text">
            <a class="track-title yt-title-link" href="/youtube/watch/<?= htmlspecialchars($video['id']) ?>?q=<?= urlencode($q) ?>"><?= htmlspecialchars($video['title']) ?></a>
            <span class="track-artist">
              <?= htmlspecialchars($video['artist'] !== '' ? $video['artist'] : 'Canal desconhecido') ?>
              <?php if ($video['views'] > 0): ?> · <?= htmlspecialchars($fmtViews($video['views'])) ?> visualizações<?php endif; ?>
            </span>
          </div>
        </div>
        <span class="track-duration col-dur"><?= $fmtDur($video['duration']) ?></span>
        <div class="track-actions yt-actions">
          <a class="icon-btn" href="/youtube/watch/<?= htmlspecialchars($video['id']) ?>?autoplay=1&q=<?= urlencode($q) ?>"
             title="Assistir aqui" aria-label="Assistir aqui"><?= icon('play', 17) ?></a>
          <a class="icon-btn" href="<?= htmlspecialchars($video['url']) ?>" target="_blank" rel="noopener"
             title="Abrir no YouTube" aria-label="Abrir no YouTube"><?= icon('external', 17) ?></a>
          <?php if ($inLibrary !== null): ?>
            <a class="btn-ghost yt-inlib" href="/music/<?= (int) $inLibrary ?>" title="Já está na biblioteca">
              <?= icon('check', 15) ?> Na biblioteca
            </a>
          <?php else: ?>
            <form method="post" action="/youtube/download" data-yt-download>
              <input type="hidden" name="video_id" value="<?= htmlspecialchars($video['id']) ?>">
              <input type="hidden" name="title" value="<?= htmlspecialchars($video['title']) ?>">
              <input type="hidden" name="artist" value="<?= htmlspecialchars($video['artist']) ?>">
              <input type="hidden" name="q" value="<?= htmlspecialchars($q) ?>">
              <?php if (!empty($playlist)): ?>
                <input type="hidden" name="playlist" value="<?= htmlspecialchars($playlist['id']) ?>">
              <?php endif; ?>
              <button class="btn yt-download-btn" type="submit"><?= icon('download', 15) ?> Baixar MP3</button>
            </form>
          <?php endif; ?>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
  <p class="help">Clique na miniatura ou no ▶ para assistir aqui mesmo. O download pode levar alguns segundos (converte o áudio para MP3). Depois, edite título/artista/capa na página da música, se precisar.</p>

<?php elseif ($q === ''): ?>
  <div class="empty">
    <span class="empty-icon"><?= icon('search', 24) ?></span>
    <h2>O que você quer baixar?</h2>
    <p>Digite o nome da música e do artista, ou cole o link do vídeo. A gente encontra aqui e baixa direto para a sua biblioteca.</p>
  </div>
<?php endif; ?>

<script>
// Durante o download, desabilita o botão para não baixar duas vezes.
document.querySelectorAll('form[data-yt-download]').forEach((form) => {
  form.addEventListener('submit', () => {
    const btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Baixando… não feche esta página'; }
  });
});
</script>

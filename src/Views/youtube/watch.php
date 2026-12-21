<?php
use Wagner\ProjetoC\Services\Youtube;

$fmtDur = fn(int $s): string => $s > 0 ? gmdate($s >= 3600 ? 'G:i:s' : 'i:s', $s) : '--:--';
$fmtNum = function (int $v): string {
    if ($v >= 1000000) return number_format($v / 1000000, 1, ',', '.') . ' mi';
    if ($v >= 1000) return number_format($v / 1000, 1, ',', '.') . ' mil';
    return (string) $v;
};
$backQ = $q !== '' ? '?q=' . urlencode($q) : '';
$currentReturn = '/youtube/watch/' . $video['id'] . $backQ;
$inLibrary = $downloaded[$video['id']] ?? null;
$description = trim((string) ($video['description'] ?? ''));
?>
<div class="page-head">
  <div>
    <h1>Assistir</h1>
    <p class="sub">Vídeo do YouTube, tocando aqui mesmo — e dá para baixar o MP3 sem sair desta tela.</p>
  </div>
  <a class="btn-ghost" href="/youtube<?= $backQ ?>"><?= icon('arrow-left', 16) ?> Buscar no YouTube</a>
</div>

<?php if (!empty($error)): ?>
  <div class="flash erro" role="alert" style="cursor:default"><?= icon('alert', 16) ?><span><?= htmlspecialchars($error) ?></span></div>
<?php endif; ?>

<div class="yt-player">
  <iframe src="<?= htmlspecialchars(Youtube::embedUrl($video['id'], $autoplay)) ?>"
          title="<?= htmlspecialchars($video['title']) ?>"
          loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>
</div>

<h2 class="yt-watch-title"><?= htmlspecialchars($video['title']) ?></h2>
<p class="yt-watch-meta">
  <?php if ($video['artist'] !== ''): ?><strong><?= htmlspecialchars($video['artist']) ?></strong> · <?php endif; ?>
  <?php if ($video['views'] > 0): ?><?= $fmtNum($video['views']) ?> visualizações · <?php endif; ?>
  <?php if (($video['likes'] ?? 0) > 0): ?><?= icon('heart', 13) ?> <?= $fmtNum($video['likes']) ?> · <?php endif; ?>
  <?= $fmtDur($video['duration']) ?>
</p>

<div class="yt-watch-actions">
  <?php if ($inLibrary !== null): ?>
    <a class="btn-ghost" href="/music/<?= (int) $inLibrary ?>"><?= icon('check', 16) ?> Já na sua biblioteca</a>
  <?php else: ?>
    <form method="post" action="/youtube/download" data-yt-download>
      <input type="hidden" name="video_id" value="<?= htmlspecialchars($video['id']) ?>">
      <input type="hidden" name="title" value="<?= htmlspecialchars($video['title']) ?>">
      <input type="hidden" name="artist" value="<?= htmlspecialchars($video['artist']) ?>">
      <input type="hidden" name="return" value="<?= htmlspecialchars($currentReturn) ?>">
      <button class="btn" type="submit"><?= icon('download', 16) ?> Baixar MP3 para a biblioteca</button>
    </form>
  <?php endif; ?>
  <a class="btn-ghost" href="<?= htmlspecialchars($video['url']) ?>" target="_blank" rel="noopener">
    <?= icon('external', 15) ?> Abrir no YouTube
  </a>
  <button class="btn-ghost" type="button" data-copy-link="<?= htmlspecialchars($video['url']) ?>">
    <?= icon('link', 15) ?> Copiar link
  </button>
</div>

<?php if ($description !== ''): ?>
  <details class="yt-desc form-card">
    <summary>Descrição do vídeo</summary>
    <p><?= nl2br(htmlspecialchars($description)) ?></p>
  </details>
<?php endif; ?>

<?php if ($related): ?>
  <div class="page-head yt-up-next-head">
    <div>
      <h2>A seguir</h2>
      <p class="sub">Vídeos parecidos — clique para assistir aqui ou baixe o MP3.</p>
    </div>
  </div>

  <div class="track-list">
    <?php foreach ($related as $candidate): ?>
      <?php $candidateInLibrary = $downloaded[$candidate['id']] ?? null; ?>
      <div class="track yt-track">
        <a href="/youtube/watch/<?= htmlspecialchars($candidate['id']) ?><?= $backQ ?>" aria-label="Assistir <?= htmlspecialchars($candidate['title']) ?>">
          <img class="yt-thumb" src="<?= htmlspecialchars($candidate['thumbnail']) ?>" alt="" loading="lazy">
        </a>
        <div class="track-main yt-main">
          <div class="track-text">
            <a class="track-title yt-title-link" href="/youtube/watch/<?= htmlspecialchars($candidate['id']) ?><?= $backQ ?>"><?= htmlspecialchars($candidate['title']) ?></a>
            <span class="track-artist"><?= htmlspecialchars($candidate['artist'] !== '' ? $candidate['artist'] : 'Canal desconhecido') ?></span>
          </div>
        </div>
        <span class="track-duration col-dur"><?= $fmtDur($candidate['duration']) ?></span>
        <div class="track-actions yt-actions">
          <a class="icon-btn" href="/youtube/watch/<?= htmlspecialchars($candidate['id']) ?>?autoplay=1<?= $q !== '' ? '&q=' . urlencode($q) : '' ?>"
             title="Assistir" aria-label="Assistir"><?= icon('play', 17) ?></a>
          <?php if ($candidateInLibrary !== null): ?>
            <a class="btn-ghost yt-inlib" href="/music/<?= (int) $candidateInLibrary ?>"><?= icon('check', 15) ?> Na biblioteca</a>
          <?php else: ?>
            <form method="post" action="/youtube/download" data-yt-download>
              <input type="hidden" name="video_id" value="<?= htmlspecialchars($candidate['id']) ?>">
              <input type="hidden" name="title" value="<?= htmlspecialchars($candidate['title']) ?>">
              <input type="hidden" name="artist" value="<?= htmlspecialchars($candidate['artist']) ?>">
              <input type="hidden" name="return" value="<?= htmlspecialchars($currentReturn) ?>">
              <button class="btn yt-download-btn" type="submit"><?= icon('download', 15) ?> Baixar MP3</button>
            </form>
          <?php endif; ?>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>

<script>
// Download: desabilita o botão para não baixar duas vezes.
document.querySelectorAll('form[data-yt-download]').forEach((form) => {
  form.addEventListener('submit', () => {
    const btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Baixando… não feche esta página'; }
  });
});
// Copiar link do vídeo.
document.querySelectorAll('[data-copy-link]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copyLink);
      const original = btn.innerHTML;
      btn.innerHTML = 'Link copiado!';
      setTimeout(() => { btn.innerHTML = original; }, 2000);
    } catch { /* clipboard indisponível */ }
  });
});
</script>

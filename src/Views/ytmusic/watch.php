<?php
require_once __DIR__ . '/_helpers.php';

use Wagner\ProjetoC\Services\Youtube;

$vId = (string) $track['id'];
$title = (string) ($track['title'] !== '' ? $track['title'] : 'Vídeo do YouTube');
$artist = (string) ($track['artist'] ?? '');
$artistLabel = $artist !== '' ? $artist : 'Canal desconhecido';
$liked = isset($likedIds[$vId]);
$description = trim((string) ($track['description'] ?? ''));
$poster = ytm_thumb($vId, 'hqdefault');
?>
<div class="ytm-page ytm-watch" data-ytm-watch-page>
  <?php if (!empty($error)): ?>
    <div class="flash erro" role="alert" style="cursor:default">
      <?= icon('alert', 16) ?><span><?= htmlspecialchars($error) ?></span>
    </div>
  <?php endif; ?>

  <div class="ytm-watch-hero"
       data-ytm-watch-main
       data-video-id="<?= htmlspecialchars($vId) ?>"
       data-title="<?= htmlspecialchars($title) ?>"
       data-artist="<?= htmlspecialchars($artist) ?>"
       data-duration="<?= (int) $track['duration'] ?>"
       data-thumbnail="<?= htmlspecialchars($track['thumbnail'] ?? '') ?>"
       data-liked="<?= $liked ? '1' : '0' ?>">
    <button class="ytm-watch-poster" type="button" data-ytm-watch-play aria-label="Tocar <?= htmlspecialchars($title) ?> e abrir o vídeo">
      <img src="<?= htmlspecialchars($poster) ?>" alt=""
           onerror="this.onerror=null;this.src='<?= htmlspecialchars(ytm_thumb($vId)) ?>'">
      <span class="ytm-watch-poster-play"><?= icon('play', 30) ?></span>
    </button>

    <div class="ytm-watch-info">
      <span class="ytm-kicker"><?= icon('video', 13) ?> Vídeo do YouTube</span>
      <h1><?= htmlspecialchars($title) ?></h1>
      <p class="ytm-watch-meta">
        <strong><?= htmlspecialchars($artistLabel) ?></strong>
        <?php if ((int) ($track['views'] ?? 0) > 0): ?> · <?= htmlspecialchars(ytm_fmt_num((int) $track['views'])) ?> visualizações<?php endif; ?>
        <?php if ((int) ($track['likes'] ?? 0) > 0): ?> · <?= htmlspecialchars(ytm_fmt_num((int) $track['likes'])) ?> curtidas no YouTube<?php endif; ?>
        <?php if ((int) $track['duration'] > 0): ?> · <?= ytm_fmt_dur((int) $track['duration']) ?><?php endif; ?>
      </p>

      <div class="ytm-watch-actions">
        <button class="btn" type="button" data-ytm-watch-play><?= icon('play', 15) ?> Tocar agora</button>
        <?php if ($mix): ?>
          <button class="btn-ghost" type="button" data-ytm-watch-shuffle><?= icon('shuffle', 15) ?> Aleatório</button>
        <?php endif; ?>
        <button class="icon-btn ytm-main-like<?= $liked ? ' is-fav' : '' ?>" type="button" data-ytm-like
                aria-label="<?= $liked ? 'Remover das curtidas' : 'Curtir' ?>"
                title="<?= $liked ? 'Remover das curtidas' : 'Curtir' ?>"><?= icon('heart', 18) ?></button>
        <button class="icon-btn" type="button" data-ytm-add
                aria-label="Adicionar à playlist" title="Adicionar à playlist"><?= icon('plus', 18) ?></button>
        <a class="btn-ghost" href="/youtube/watch/<?= htmlspecialchars($vId) ?>" target="_blank" rel="noopener"
           title="Abre a página de download na biblioteca local">
          <?= icon('download', 15) ?> Baixar MP3
        </a>
        <a class="btn-ghost" href="<?= htmlspecialchars(Youtube::watchUrl($vId)) ?>" target="_blank" rel="noopener">
          <?= icon('external', 15) ?> Abrir no YouTube
        </a>
        <button class="btn-ghost" type="button" data-copy-link="<?= htmlspecialchars(Youtube::watchUrl($vId)) ?>">
          <?= icon('link', 15) ?> Copiar link
        </button>
      </div>

      <?php if ($description !== ''): ?>
        <details class="ytm-desc">
          <summary>Descrição do vídeo</summary>
          <p><?= nl2br(htmlspecialchars($description)) ?></p>
        </details>
      <?php endif; ?>
    </div>
  </div>

  <section class="ytm-section">
    <div class="ytm-section-head">
      <div>
        <h2>Mix / A seguir</h2>
        <p class="ytm-muted">Músicas parecidas para continuar a partir deste vídeo.</p>
      </div>
      <?php if ($mix): ?>
        <div class="ytm-section-actions">
          <button class="btn-ghost" type="button" data-ytm-play-list="ytm-mix"><?= icon('play', 15) ?> Tocar mix</button>
        </div>
      <?php endif; ?>
    </div>
    <?php if ($mix): ?>
      <?php
        $tracks = $mix;
        $listId = 'ytm-mix';
        $showViews = true;
        $playlistId = null;
        include __DIR__ . '/_tracks.php';
      ?>
    <?php else: ?>
      <p class="ytm-muted">
        <?= $ytAvailable
            ? 'Nenhuma sugestão encontrada para este vídeo agora.'
            : 'Sem sugestões: o yt-dlp não está disponível para carregar o mix.' ?>
      </p>
    <?php endif; ?>
  </section>
</div>

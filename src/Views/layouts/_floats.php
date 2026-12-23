<?php
$vynlFloats = vynl_float_settings($appSettings ?? []);
if (!$vynlFloats['enabled'] || $vynlFloats['items'] === []) {
    return;
}
?>
<div class="vynl-floats" id="vynl-floats" aria-hidden="true"></div>
<script type="application/json" id="vynl-floats-data"><?= json_encode([
    'items' => $vynlFloats['items'],
    'count' => $vynlFloats['count'],
    'duration' => $vynlFloats['duration'],
], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?></script>
<script src="/js/floats.js"></script>

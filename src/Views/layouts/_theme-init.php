<?php
$themeFonts = [];
foreach (vynl_themes() as $key => $theme) {
    if ($theme['fonts'] !== '') {
        $themeFonts[$key] = $theme['fonts'];
    }
}
?>
<script>
    (function () {
        var allowed = <?= json_encode(vynl_theme_keys(), JSON_UNESCAPED_SLASHES) ?>;
        var fonts = <?= json_encode($themeFonts, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?>;

        function setThemeFonts(theme) {
            var link = document.getElementById('vynl-theme-fonts');
            var query = fonts[theme] || '';
            if (!query) {
                if (link) {
                    link.remove();
                }
                return;
            }
            if (!link) {
                link = document.createElement('link');
                link.id = 'vynl-theme-fonts';
                link.rel = 'stylesheet';
                document.head.appendChild(link);
            }
            var href = 'https://fonts.googleapis.com/css2?family=' + query + '&display=swap';
            if (link.getAttribute('href') !== href) {
                link.setAttribute('href', href);
            }
        }

        window.vynlSetThemeFonts = setThemeFonts;

        var current = document.documentElement.getAttribute('data-theme') || 'default';
        if (current !== 'default' && allowed.indexOf(current) === -1) {
            current = 'default';
        }
        var theme = current;

        try {
            var stored = localStorage.getItem('vynlTheme');
            if (stored === 'default') {
                theme = 'default';
            } else if (stored && allowed.indexOf(stored) !== -1) {
                theme = stored;
            }
        } catch (e) {}

        if (theme !== 'default') {
            document.documentElement.setAttribute('data-theme', theme);
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
        setThemeFonts(theme);
    })();
</script>

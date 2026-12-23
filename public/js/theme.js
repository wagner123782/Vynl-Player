(() => {
    'use strict';

    const STORAGE_KEY = 'vynlTheme';

    const THEMES = (() => {
        const values = new Set(['default']);
        document.querySelectorAll('.theme-select option, input.theme-select[type="radio"]').forEach((control) => {
            if (control.value) {
                values.add(control.value);
            }
        });
        return Array.from(values);
    })();

    const root = document.documentElement;

    const normalize = (value) => (THEMES.includes(value) ? value : 'default');

    const persistTheme = (theme) => {
        try {
            fetch('/settings/theme', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify({ theme }),
                keepalive: true,
            }).catch(() => {});
        } catch {}
    };

    const apply = (value) => {
        const theme = normalize(value);
        if (theme === 'default') {
            root.removeAttribute('data-theme');
        } else {
            root.setAttribute('data-theme', theme);
        }
        document.querySelectorAll('.theme-select').forEach((control) => {
            if (control instanceof HTMLInputElement && control.type === 'radio') {
                control.checked = control.value === theme;
            } else if (control.value !== theme) {
                control.value = theme;
            }
        });
        if (typeof window.vynlSetThemeFonts === 'function') {
            window.vynlSetThemeFonts(theme);
        }
    };

    const read = () => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored !== null && THEMES.includes(stored)) {
                return stored;
            }
        } catch {}
        const attr = root.getAttribute('data-theme');
        return normalize(attr || 'default');
    };

    apply(read());

    document.addEventListener('change', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement) || !target.classList.contains('theme-select')) {
            return;
        }
        if (!(target instanceof HTMLSelectElement) && !(target instanceof HTMLInputElement)) {
            return;
        }
        const theme = normalize(target.value);
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch {}
        apply(theme);
        persistTheme(theme);
    });

    window.addEventListener('storage', (event) => {
        if (event.key === STORAGE_KEY) {
            apply(event.newValue || 'default');
        }
    });

    window.addEventListener('pageshow', () => {
        apply(read());
    });
})();

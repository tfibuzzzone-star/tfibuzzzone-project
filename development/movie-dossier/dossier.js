(function () {
    'use strict';

    const dossier = document.querySelector('.cd[data-film-slug]');
    if (!dossier) return;

    const trailer = dossier.querySelector('.cd-trailer[data-video]');
    const dialog = dossier.querySelector('.cd-dialog');
    const player = dialog?.querySelector('.cd-player');
    if (trailer && dialog && player && typeof dialog.showModal === 'function') {
        const watchSection = dossier.querySelector('#cd-watch');
        let jumpingToWatch = false;
        trailer.addEventListener('click', (event) => {
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
            const id = trailer.dataset.video;
            if (!/^[A-Za-z0-9_-]{11}$/.test(id ?? '') || dialog.open) return;
            event.preventDefault();
            const frame = document.createElement('iframe');
            frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1';
            frame.title = 'Official trailer for ' + dossier.querySelector('h1').textContent;
            frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
            frame.allowFullscreen = true;
            frame.referrerPolicy = 'strict-origin-when-cross-origin';
            player.replaceChildren(frame);
            dialog.showModal();
        });

        dialog.addEventListener('close', () => {
            player.replaceChildren();
            if (jumpingToWatch) {
                jumpingToWatch = false;
                window.location.hash = watchSection.id;
                watchSection.focus({ preventScroll: true });
                watchSection.scrollIntoView();
            } else if (document.activeElement === document.body || dialog.contains(document.activeElement)) {
                trailer.focus();
            }
        });

        dialog.querySelector('.cd-watch-jump')?.addEventListener('click', (event) => {
            if (!watchSection || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            event.preventDefault();
            jumpingToWatch = true;
            dialog.close();
        });
    }

    const save = dossier.querySelector('.cd-save');
    const slug = dossier.dataset.filmSlug;
    if (!save || !slug) return;

    const key = 'tfbz-watchlist';
    const saveIcon = save.querySelector('.cd-save-icon');
    function read() {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        try {
            const data = JSON.parse(raw);
            return Array.isArray(data) ? data.filter((item) => item && typeof item.slug === 'string') : [];
        } catch {
            return [];
        }
    }

    function display(added) {
        save.setAttribute('aria-pressed', String(added));
        if (saveIcon) saveIcon.textContent = added ? '✓' : '+';
    }

    try {
        display(read().some((item) => item.slug === slug));
        save.hidden = false;
    } catch {
        return;
    }

    save.addEventListener('click', () => {
        try {
            const list = read();
            const next = list.filter((item) => item.slug !== slug);
            const added = next.length === list.length;
            if (added) {
                next.unshift({
                    slug,
                    title: dossier.querySelector('h1').textContent,
                    img: dossier.querySelector('img.cd-poster')?.getAttribute('src') ?? '',
                });
            }
            localStorage.setItem(key, JSON.stringify(next.slice(0, 40)));
            display(added);
        } catch {
            save.textContent = 'My list unavailable';
            save.disabled = true;
        }
    });
}());

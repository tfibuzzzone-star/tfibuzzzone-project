(() => {
    'use strict';

    const mediaRails = '.tfbz-poster-shelf, .dh-brands, .dh-strow';
    const cardDetails = new WeakMap();
    const trackedImages = new WeakSet();
    const releaseDate = new Intl.DateTimeFormat('en-US', {
        month: 'short', day: 'numeric', timeZone: 'UTC'
    });

    // The production rail script moves artwork and removes its old captions.
    // Remember the original metadata before it is lost to that presentation.
    function rememberRemovedCopy(records) {
        for (const record of records) {
            const card = record.target;
            if (!(card instanceof Element) || !card.parentElement?.matches(mediaRails)) continue;
            const saved = cardDetails.get(card) || {};
            for (const node of record.removedNodes) {
                if (!(node instanceof Element)) continue;
                if (node.matches('.dh-rating-unified')) saved.score = node.textContent.trim();
                const count = card.matches('.dh-star') && node.querySelector('small');
                if (count) saved.count = count.textContent.trim();
                const date = node.querySelector('time');
                if (date) saved.release = date.dateTime;
            }
            cardDetails.set(card, saved);
        }
    }

    const earlyCopyObserver = !document.body || document.getElementById('tfbzdh')
        ? new MutationObserver(rememberRemovedCopy) : null;
    earlyCopyObserver?.observe(document.documentElement, { childList: true, subtree: true });

    function decorateMeters() {
        const meters = document.querySelectorAll('.tfbz-meter-critic, .tfbzfu-ratingcard--critics, .dh-rating-unified[data-critic-value]');
        for (const meter of meters) {
            if (meter.querySelector(':scope > .obsidian-meter')) continue;
            const explicit = meter.getAttribute('data-critic-value');
            const summary = meter.querySelector(':scope > p strong, :scope > .tfbzfu-stamp');
            const fraction = summary?.textContent.match(/(\d+(?:\.\d+)?)\s*\/\s*(5|10)\b/);
            const score = explicit !== null && explicit !== '' ? Number(explicit) / 5
                : fraction ? Number(fraction[1]) / Number(fraction[2]) : null;
            if (score === null && !/\b(?:pending|awaiting)\b/i.test(meter.textContent)) continue;
            if (score !== null && (!Number.isFinite(score) || score < 0 || score > 1)) continue;
            const bar = document.createElement('span');
            bar.className = 'obsidian-meter';
            bar.setAttribute('aria-hidden', 'true');
            if (score !== null) {
                bar.style.setProperty('--score-progress', (score * 100) + '%');
                bar.classList.add(score >= .75 ? 'obsidian-score-high' : 'obsidian-score-mid');
            }
            const anchor = summary?.parentElement === meter ? summary : summary?.parentElement;
            if (anchor) anchor.after(bar);
            else meter.append(bar);
        }
    }

    function decorateRails(home) {
        if (!home) return;
        const tracks = home.querySelectorAll('.rx-rail, .tfbz-poster-shelf, .dh-brands, .dh-yrow, .dh-strow, #tfbz-home-story-grid');
        for (const track of tracks) {
            if (track.hasAttribute('data-obsidian-rail')) continue;
            track.setAttribute('data-obsidian-rail', '');
            const update = () => {
                const remaining = track.scrollWidth - track.clientWidth;
                track.toggleAttribute('data-obsidian-left', remaining > 2 && track.scrollLeft > 2);
                track.toggleAttribute('data-obsidian-right', remaining > 2 && track.scrollLeft < remaining - 2);
            };
            track.addEventListener('scroll', update, { passive: true });
            if (window.ResizeObserver) new ResizeObserver(update).observe(track);
            update();
        }
    }

    function decorateStories(home) {
        const posts = home.querySelectorAll('#tfbz-home-story-grid > .wp-block-post');
        for (const post of posts) {
            const tile = post.querySelector('a.rx-tile');
            const title = tile?.getAttribute('aria-label')?.trim();
            const previous = post.querySelector('.obsidian-story-caption');
            if (!title) continue;
            if (previous?.dataset.storyHref === tile.href && previous.dataset.storyTitle === title) continue;

            const caption = document.createElement('span');
            caption.className = 'obsidian-story-caption';
            caption.dataset.storyHref = tile.href;
            caption.dataset.storyTitle = title;
            const headline = document.createElement('span');
            headline.className = 'obsidian-story-headline';
            headline.setAttribute('aria-hidden', 'true'); // The image link already carries the headline.
            headline.textContent = title;
            caption.append(headline);

            // The legacy carousel removes the WordPress date block. Its dated
            // permalink still carries the publication date for these stories.
            const originalDate = post.querySelector('.wp-block-post-date time');
            const permalink = new URL(tile.href);
            const datedPath = permalink.origin === location.origin
                ? permalink.pathname.match(/^\/(\d{4})\/(\d{2})\/(\d{2})\//)
                : null;
            if (originalDate) caption.append(originalDate.cloneNode(true));
            else if (datedPath) {
                const date = datedPath.slice(1).join('-');
                const parsed = new Date(date);
                if (Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(date)) {
                    const time = document.createElement('time');
                    time.dateTime = date;
                    time.textContent = parsed.toLocaleDateString('en-GB', {
                        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
                    });
                    caption.append(time);
                }
            }
            previous?.remove();
            tile.after(caption);
        }
    }

    function decorateMedia(home) {
        for (const rail of home.querySelectorAll(mediaRails)) {
            for (const card of rail.children) {
                const tile = card.querySelector(':scope > .rx-tile');
                const image = tile?.querySelector('img');
                if (image && !trackedImages.has(image)) {
                    trackedImages.add(image);
                    const ready = () => image.setAttribute('data-obsidian-ready', '');
                    if (image.complete && image.naturalWidth) ready();
                    else image.addEventListener('load', ready, { once: true });
                }
                if (!tile || card.hasAttribute('data-rx-omit')) continue;
                const title = (tile.getAttribute('aria-label') || card.getAttribute('aria-label'))?.trim();
                if (!title) continue;

                const original = cardDetails.get(card) || {};
                const liveScore = card.querySelector('.dh-rating-unified, .tfbz-sx-score');
                const score = rail.closest('#dh-picks') && (original.score || liveScore?.textContent.trim());
                const date = card.dataset.watchDate || card.dataset.release || original.release;
                const parsed = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date);
                const dateLabel = parsed && Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(date)
                    ? releaseDate.format(parsed) : '';
                const source = card.dataset.tfbzMovie || tile.href || card.href || '';
                const year = source.match(/(?:-|\()((?:19|20)\d{2})(?:[)/]|$)/)?.[1];
                const count = card.matches('.dh-star') && (original.count || card.querySelector('small')?.textContent.trim());
                const meta = count || score || dateLabel || year || '';
                const previous = card.querySelector(':scope > .obsidian-media-caption');
                if (previous?.dataset.signature === title + '\n' + meta) continue;

                const caption = document.createElement('span');
                caption.className = 'obsidian-media-caption';
                caption.dataset.signature = title + '\n' + meta;
                const heading = document.createElement('span');
                heading.className = 'obsidian-media-title';
                heading.textContent = title;
                heading.setAttribute('aria-hidden', 'true');
                caption.append(heading);
                if (meta) {
                    const line = document.createElement(dateLabel && meta === dateLabel ? 'time' : 'span');
                    line.className = 'obsidian-media-meta';
                    if (line.tagName === 'TIME') line.dateTime = date;
                    if (score) line.classList.add('obsidian-media-score');
                    line.textContent = meta;
                    caption.append(line);
                }
                if (previous) previous.replaceWith(caption);
                else tile.after(caption);
            }
        }
    }

    function frameHero(home) {
        for (const image of home.querySelectorAll('.dh-imax-art picture.tfbz-hero-picture img')) {
            const art = image.closest('.dh-imax-art');
            const update = () => {
                const width = image.naturalWidth || Number(image.getAttribute('width'));
                const height = image.naturalHeight || Number(image.getAttribute('height'));
                const portrait = width > 0 && height > width;
                art.toggleAttribute('data-obsidian-portrait', portrait);
                if (!portrait) return;
                art.style.setProperty('--hero-image-ratio', width / height);
                if (!image.complete || !image.naturalWidth || !image.currentSrc) return;
                const source = new URL(image.currentSrc);
                if (source.protocol === 'https:' || source.protocol === 'http:') {
                    art.style.setProperty('--hero-image-bleed', 'url(' + JSON.stringify(source.href) + ')');
                }
            };
            image.addEventListener('load', update);
            update();
        }
    }

    function alignHomepageNavigation() {
        const links = document.querySelector('.tfbz-site-header .tfbz-desktop-links');
        const outlet = document.querySelector('#tfbz-premium-nav .desktop-nav .nav-triggers');
        if (!links || !outlet || outlet.children.length) return;
        const placeholder = document.createComment('desktop navigation position');
        links.before(placeholder);
        const desktop = matchMedia('(min-width: 1024px)');
        const align = () => {
            const available = [...outlet.children].every(child => child === links);
            if (desktop.matches && available) {
                if (links.parentElement !== outlet) outlet.append(links);
            } else if (links.parentElement === outlet) {
                placeholder.after(links);
            }
        };
        desktop.addEventListener('change', align);
        new MutationObserver(align).observe(outlet, { childList: true });
        align();
    }

    function initialize() {
        if (earlyCopyObserver) {
            rememberRemovedCopy(earlyCopyObserver.takeRecords());
            earlyCopyObserver.disconnect();
        }
        decorateMeters();
        const home = document.getElementById('tfbzdh');
        if (!home) return;
        alignHomepageNavigation();
        frameHero(home);
        const refresh = () => {
            decorateRails(home);
            decorateMeters();
            decorateStories(home);
            decorateMedia(home);
        };
        refresh();
        let scheduled = false;
        new MutationObserver(records => {
            rememberRemovedCopy(records);
            if (scheduled) return;
            scheduled = true;
            requestAnimationFrame(() => {
                scheduled = false;
                refresh();
            });
        }).observe(home, { childList: true, subtree: true });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
    else initialize();
})();

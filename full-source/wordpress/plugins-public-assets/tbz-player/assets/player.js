(() => {
    'use strict';
    const config = window.tbzPlayerConfig;
    if (!config || !window.HTMLDialogElement || window.tbzPlayer) return;

    const shortcuts = {
        ' ': 'play', k: 'play', j: 'back', l: 'forward', m: 'mute', f: 'fullscreen', c: 'cc', x: 'xray',
        ArrowLeft: 'back5', ArrowRight: 'forward5',
    };
    const speeds = [.5, 1, 1.25, 1.5, 2];
    const icons = {
        back: '<path d="m14 5-7 7 7 7M7 12h14"/>',
        play: '<path fill="currentColor" stroke="none" d="M8 5v14l11-7z"/>',
        pause: '<path d="M9 5v14M15 5v14"/>',
        speaker: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>',
        muted: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',
        fullscreen: '<path d="M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5"/>',
        compress: '<path d="M4 9h5V4m11 5h-5V4m5 11h-5v5M4 15h5v5"/>',
        settings: '<path d="M5 7h14M5 12h14M5 17h14"/><circle fill="currentColor" cx="9" cy="7" r="1.5"/><circle fill="currentColor" cx="15" cy="12" r="1.5"/><circle fill="currentColor" cx="10" cy="17" r="1.5"/>',
    };
    const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
    const button = (action, name, content) => '<button type="button" data-action="' + action + '" aria-label="' + name + '" title="' + name + '">' + (content || name) + '</button>';
    const stamp = seconds => {
        const time = Math.max(0, Math.floor(Number(seconds) || 0));
        const minutes = Math.floor(time / 60);
        return (minutes >= 60 ? Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') : minutes) +
            ':' + String(time % 60).padStart(2, '0');
    };
    const value = n => Number.isFinite(Number(n)) ? Number(n) : 0;
    function resolution(width, height) {
        if (!height) return '';
        const tier = width >= 15360 || height >= 8640 ? '16K' :
            width >= 7680 || height >= 4320 ? '8K' :
            width >= 3840 || height >= 2160 ? '4K UHD' :
            width >= 2560 || height >= 1440 ? '2K' : height >= 1080 ? 'HD' : '';
        return height + 'p' + (tier ? ' ' + tier : '');
    }
    const lenses = [
        ['original', 'Original'], ['fill', 'Fill Screen'], ['imax-gt', '1.43:1 IMAX GT'], ['imax', '1.90:1 IMAX'],
        ['scope', '2.39:1 Scope'], ['epiq', '1.85:1 EPIQ'],
    ];
    const lensRatios = { 'imax-gt': 1.43, imax: 1.90, scope: 2.39, epiq: 1.85 };
    const grades = [
        ['off', 'Standard'], ['laser', 'IMAX Laser'], ['hdr', 'Cinema HDR'],
        ['anaglyph', '3D Anaglyph'], ['sbs', '3D SBS'],
    ];
    const borders = [['auto', 'Auto'], ['max', 'Pulse Max'], ['off', 'Off']];

    function frameIsHDR(video) {
        if (!window.VideoFrame || video.readyState < 2) return false;
        try {
            const frame = new VideoFrame(video, { timestamp: 0 });
            const transfer = frame.colorSpace.transfer;
            frame.close();
            return transfer === 'pq' || transfer === 'hlg' || transfer === 'smpte2084' || transfer === 'arib-std-b67';
        } catch { return false; }
    }
    const acousticModes = [
        ['spatial', 'Spatial', 'IMAX Spatial'], ['voice', 'Voice+', 'Telugu Dialogue Boost'],
        ['bass', 'Bass', 'Sub-Bass Theater'], ['standard', 'Orig', 'Studio Original'],
    ];
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let lastHaptic = -Infinity;
    function haptic() {
        const now = performance.now();
        if (now - lastHaptic < 65 || reducedMotion.matches || !matchMedia('(pointer: coarse)').matches) return;
        lastHaptic = now;
        navigator.vibrate?.(8);
    }

    const scriptRequests = new Map();
    const mediaRecords = new Map();
    const mediaRequests = new Map();
    let dialog;
    let active;
    let activeDrawer = null;
    let idleTimer;
    let isSeeking = false;
    let lastTap;
    let touchStart;
    const query = selector => dialog.querySelector(selector);

    function endpoint(path, params = {}) {
        const url = new URL(config.rest, location.href);
        if (url.searchParams.has('rest_route')) url.searchParams.set('rest_route', url.searchParams.get('rest_route') + path);
        else url.pathname += path;
        Object.entries(params).forEach(([key, val]) => { if (val) url.searchParams.set(key, val); });
        return url.href;
    }

    function request(path, params, signal) {
        const controller = new AbortController();
        const cancel = () => controller.abort();
        if (signal?.aborted) cancel();
        else signal?.addEventListener('abort', cancel, { once: true });
        const timeout = setTimeout(cancel, path === 'media' ? 6500 : 4500);
        return fetch(endpoint(path, params), {
            signal: controller.signal,
            headers: config.nonce && path.startsWith('resume/') ? { 'X-WP-Nonce': config.nonce } : {},
        }).then(response => response.ok ? response.json() : null).finally(() => {
            clearTimeout(timeout);
            signal?.removeEventListener('abort', cancel);
        });
    }

    function loadMedia(id, slug) {
        if (!id && !slug) return;
        const key = id ? 'id:' + id : 'slug:' + slug;
        if (mediaRecords.has(key)) return mediaRecords.get(key);
        if (!mediaRequests.has(key)) {
            mediaRequests.set(key, request('media', { id, slug }).then(record => {
                if (record?.id) mediaRecords.set(key, record);
                return record;
            }).catch(() => null).finally(() => mediaRequests.delete(key)));
        }
        return mediaRequests.get(key);
    }

    function loadScript(url, available) {
        if (available()) return Promise.resolve();
        if (!scriptRequests.has(url)) {
            const promise = new Promise((resolve, reject) => {
                let script = [...document.scripts].find(item => item.src === url);
                const created = !script;
                script ||= document.createElement('script');
                const elapsed = Date.now();
                const interval = setInterval(() => {
                    if (available()) finish(true);
                    else if (Date.now() - elapsed > 10000) finish(false);
                }, 100);
                const fail = () => finish(false);
                function finish(ready) {
                    clearInterval(interval);
                    script.removeEventListener('error', fail);
                    if (ready) resolve();
                    else {
                        if (created) script.remove();
                        reject(new Error('Playback library unavailable'));
                    }
                }
                script.addEventListener('error', fail, { once: true });
                if (created) {
                    script.src = url;
                    script.async = true;
                    document.head.append(script);
                }
            }).catch(error => {
                scriptRequests.delete(url);
                throw error;
            });
            scriptRequests.set(url, promise);
        }
        return scriptRequests.get(url);
    }

    function youtubeId(input) {
        if (/^[A-Za-z0-9_-]{11}$/.test(input || '')) return input;
        try {
            const url = new URL(input);
            if (url.protocol !== 'https:') return '';
            const host = url.hostname.toLowerCase();
            const segments = url.pathname.split('/').filter(Boolean);
            let id = '';
            if (host === 'youtu.be') id = segments[0];
            else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(host)) {
                id = segments[0] === 'watch' ? url.searchParams.get('v') : segments[1];
            }
            return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : '';
        } catch { return ''; }
    }

    function mediaLink(url, extensions) {
        try {
            const parsed = new URL(url, location.href);
            return parsed.protocol === 'https:' && extensions.test(parsed.pathname) ? parsed.href : '';
        } catch { return ''; }
    }

    function movieSlug(trigger) {
        const parent = trigger.closest('[data-movie-slug],[data-tfbz-movie],[data-tbz-slug],[data-tz-slug]');
        const explicit = parent?.dataset.movieSlug || parent?.dataset.tfbzMovie || parent?.dataset.tbzSlug || parent?.dataset.tzSlug;
        if (explicit) return explicit;
        const card = trigger.closest('.rx-card,.tz-card,.dh-t,.dh-pick,article,li');
        const link = card?.querySelector('a[href*="/movies/"]') || trigger.closest('a[href*="/movies/"]');
        try {
            const url = new URL(link?.href);
            const match = url.origin === location.origin && url.pathname.match(/\/movies\/([^/]+)\/?$/);
            return match?.[1] || '';
        } catch { return ''; }
    }

    function triggerMedia(trigger) {
        const slug = movieSlug(trigger);
        const id = Number(trigger.dataset.tbzPost || (!slug && config.post)) || 0;
        const fallback = youtubeId(trigger.dataset.dhVideo) || youtubeId(trigger.href);
        return { id, slug, fallback };
    }

    function updateAura(session) {
        const enabled = () => active === session && query('.tbz-glow-input').checked;
        const mode = () => active === session ? query('.tbz-music-mode').dataset.value : 'off';
        dialog.classList.toggle('tbz-glowing', enabled());
        query('#tbz-music-border').hidden = mode() === 'off';
        if ((!enabled() && mode() === 'off') || session.auraLoading || session.disposeAura) return;
        session.auraLoading = true;
        loadScript(config.gpuUrl, () => typeof window.tbzOpticalAura === 'function').then(() => {
            if (active !== session) return;
            const source = () => {
                const video = query('.tbz-media video');
                return video?.readyState >= 2 ? video : query('.tbz-poster');
            };
            session.disposeAura = window.tbzOpticalAura(query('#tbz-aura-canvas'), source, enabled, () => session.playing, {
                node: query('#tbz-music-border'), mode,
                bands: () => session.engine?.cinema?.musicBands(),
                embed: () => ['youtube', 'vimeo'].includes(session.engine?.kind),
                time: () => session.engine?.clock?.() ?? session.time,
                peak: time => (session.pulses || []).reduce((peak, marker) =>
                    Math.max(peak, Math.exp(-4 * Math.abs(marker.start - time))), 0),
            });
        }).catch(() => {}).finally(() => { session.auraLoading = false; });
    }

    function cancelNext() {
        if (active) {
            clearInterval(active.nextTimer);
            active.nextTimer = null;
            active.nextTrigger = null;
        }
        if (dialog) query('.tbz-up-next').hidden = true;
    }

    function playNext() {
        const trigger = active?.nextTrigger;
        cancelNext();
        if (trigger?.isConnected) trigger.click();
    }

    function trailerEnded(session) {
        if (active !== session) return;
        session.time = session.duration;
        saveResume(session, true);
        if (query('.tbz-loop-input').checked) {
            if (!session.engine?.setLoop) {
                session.engine?.seek(0);
                session.engine?.play();
            }
            return;
        }
        if (session.nextTimer || !query('.tbz-next-input').checked) return;
        const shelf = session.trigger.closest(config.shelfSelectors || '[data-tbz-shelf],.dh-track');
        if (!shelf) return;
        const candidates = [...shelf.querySelectorAll('[data-tbz-play],[data-dh-video],.tfbz-hero-play,.tz-play,.tfbz-trailer-play')]
            .filter(item => item.getClientRects().length && !item.closest('[hidden]'));
        const index = candidates.indexOf(session.trigger);
        const previous = triggerMedia(session.trigger);
        const next = index < 0 ? null : candidates.slice(index + 1).find(item => {
            const candidate = triggerMedia(item);
            return (candidate.id || candidate.slug || candidate.fallback) &&
                (candidate.id !== previous.id || candidate.slug !== previous.slug || candidate.fallback !== previous.fallback);
        });
        if (!next) return;
        session.nextTrigger = next;
        const label = next.dataset.dhVideoTitle || next.dataset.tbzTitle ||
            next.getAttribute('aria-label')?.replace(/^Play\s+/i, '') || 'Next trailer';
        const pill = query('.tbz-up-next');
        const text = pill.querySelector('span');
        const end = performance.now() + 4000;
        const refresh = () => {
            const remaining = Math.ceil((end - performance.now()) / 1000);
            if (remaining <= 0) playNext();
            else text.textContent = label + ' · ' + remaining + 's';
        };
        pill.hidden = false;
        refresh();
        session.nextTimer = setInterval(refresh, 150);
    }

    function create() {
        dialog = document.createElement('dialog');
        dialog.id = 'tbz-player-modal';
        dialog.setAttribute('aria-labelledby', 'tbz-cinema-title');
        dialog.innerHTML = `<div class="tbz-player-wrap">
            <div class="tbz-stage" tabindex="-1"><canvas id="tbz-aura-canvas" width="224" height="126" aria-hidden="true"></canvas><div class="tbz-media tbz-video-wrap"></div><div class="tbz-grade-cues" aria-hidden="true" hidden></div><div class="tbz-scrim" aria-hidden="true"></div><img class="tbz-poster" alt="" hidden></div>
            <div id="tbz-music-border" aria-hidden="true" hidden>
                <i class="tbz-light-top"></i><i class="tbz-light-bottom"></i><i class="tbz-light-left"></i><i class="tbz-light-right"></i>
            </div>
            <div class="tbz-viewport-controls"><div class="tbz-control-layout">
                <header class="tbz-top tbz-hud">
                    ${button('close', 'Back to TFIBuzzZone', icon('back'))}
                    <div class="tbz-title"><h2 id="tbz-cinema-title"></h2><p hidden></p><output class="tbz-format" hidden></output></div>
                </header>
                <div class="tbz-message" hidden><p role="status"></p><a class="tbz-message-link" target="_blank" rel="noopener noreferrer" hidden>Watch on YouTube ↗</a></div>
                <div class="tbz-dock tbz-hud">
                    <div class="tbz-timeline">
                        <div class="tbz-rail"><div class="tbz-buffer"></div><div class="tbz-played"></div><canvas class="tbz-energy" width="384" height="20" aria-hidden="true" hidden></canvas><div class="tbz-markers"></div></div>
                        <output class="tbz-preview" hidden><canvas width="160" height="90" aria-hidden="true" hidden></canvas><span></span></output>
                        <input type="range" class="tbz-seek" min="0" max="100" value="0" step="any" aria-label="Seek">
                    </div>
                    <div class="tbz-controls">
                        ${button('play', 'Play', icon('play'))}${button('back', 'Back 10 seconds', '↺10')}${button('forward', 'Forward 10 seconds', '10↻')}
                        ${button('mute', 'Mute', icon('speaker'))}<input class="tbz-volume" type="range" aria-label="Volume" min="0" max="100" value="100">
                        <span class="tbz-time">0:00 / 0:00</span><div class="tbz-spacer"></div>
                        ${button('skip', 'Skip intro', 'Skip intro')}
                        ${button('xray', 'Scene Pulse / X-Ray', '<span class="tbz-pulse-icon" aria-hidden="true">✦</span><span class="tbz-pulse-label">Scene Pulse</span>')}
                        ${button('settings', 'Playback settings', icon('settings'))}
                        ${button('fullscreen', 'Fullscreen', icon('fullscreen'))}
                    </div>
                </div>
                    <section class="tbz-settings tbz-settings-popover" aria-label="Playback settings" hidden>
                        <div data-tbz-youtube class="tbz-option-group" hidden><span>Speed</span><div class="tbz-pills tbz-speed" role="group" aria-label="Playback speed"></div></div>
                        <div class="tbz-option-group" hidden><span>Quality</span><div class="tbz-pills tbz-quality" role="group" aria-label="Quality"></div></div>
                        <div class="tbz-option-group" hidden><span>Chapters</span><div class="tbz-pills tbz-chapters" role="group" aria-label="Chapters"></div></div>
                        <div class="tbz-option-group" hidden><span>Audio track</span><div class="tbz-pills tbz-audio" role="group" aria-label="Audio track"></div></div>
                        <div class="tbz-option-group tbz-enhance"><span>Acoustic Mode</span><div class="tbz-pills tbz-enhance-mode" role="group" aria-label="Acoustic mode"></div><small class="tbz-acoustic-note" hidden></small></div>
                        <div data-tbz-youtube class="tbz-option-group"><span>Cinema Lens</span><div class="tbz-pills tbz-lens-mode" role="group" aria-label="Cinema Lens"></div></div>
                        <div class="tbz-option-group tbz-picture-option"><span>Picture Grade</span><div class="tbz-pills tbz-picture-mode" role="group" aria-label="Picture Grade"></div><small class="tbz-grade-note">Available on compatible direct streams.</small></div>
                        <div data-tbz-youtube class="tbz-option-group"><span>Music Border Glow</span><div class="tbz-pills tbz-music-mode" role="group" aria-label="Music Border Glow"></div></div>
                        <label class="tbz-option tbz-glow-option">Optical Cinema Glow <input type="checkbox" class="tbz-glow-input" checked></label>
                        <label data-tbz-youtube class="tbz-option">Loop Trailer <input type="checkbox" class="tbz-loop-input"></label>
                        <label data-tbz-youtube class="tbz-option">Auto-Next Trailer <input type="checkbox" class="tbz-next-input"></label>
                        <label class="tbz-option tbz-auto-xray">Auto X-Ray on pause <input type="checkbox" class="tbz-auto-xray-input"></label>
                        ${button('xray', 'Open TBZ X-Ray', 'X-Ray')}<button type="button" data-tbz-youtube data-action="cc">Captions</button>${button('pip', 'Picture-in-Picture', 'Picture-in-Picture')}${button('airplay', 'AirPlay', 'AirPlay')}<button type="button" data-tbz-youtube data-action="stats">Stats for nerds</button>
                        <p class="tbz-notice" role="status" hidden></p>
                        <a class="tbz-official" data-tbz-youtube target="_blank" rel="noopener noreferrer" hidden></a>
                    </section>
                <div class="tbz-up-next" hidden><span aria-live="off"></span>
                    ${button('next', 'Play next trailer now', 'Play next')}${button('cancel-next', 'Cancel automatic next trailer', 'Cancel')}
                </div>
                <button type="button" class="tbz-audio-tip" data-action="mute" hidden>Tap for sound</button>
                <aside class="tbz-xray" aria-label="TBZ X-Ray &amp; Scene Pulse" hidden>
                    <header><h3>TBZ X-Ray &amp; Scene Pulse</h3>${button('settings', 'Playback settings', icon('settings'))}${button('xray', 'Close X-Ray', '×')}</header><div class="tbz-xray-content"></div>
                </aside>
                <section class="tbz-stats" aria-label="Stats for nerds" hidden>
                    <header><h3>Stats for nerds</h3>${button('stats', 'Close diagnostics', 'Close')}</header><dl></dl>
                </section>
            </div></div></div>`;
        document.body.append(dialog);
        query('.tbz-stage').autofocus = true;
        const pauseSetting = query('.tbz-auto-xray-input');
        try { pauseSetting.checked = localStorage.getItem('tbz-player:auto-xray') === '1'; } catch {}
        pauseSetting.addEventListener('change', () => {
            try { localStorage.setItem('tbz-player:auto-xray', pauseSetting.checked ? '1' : '0'); } catch {}
        });
        dialog.addEventListener('click', event => {
            const action = event.target.closest('[data-action]')?.dataset.action;
            const choice = event.target.closest('.tbz-pills button');
            const source = event.target.closest('a.tbz-official, a.tbz-message-link');
            if (choice || action) haptic();
            active?.engine?.cinema?.armAudio();
            if (choice) chooseOption(choice);
            else if (action) perform(action);
            else if (source && active) openSource(source, active);
            else if (event.target.closest('.tbz-stage') && !event.target.closest('button,a,input,select,textarea,label,[role="button"]')) tapStage(event);
        });
        window.addEventListener('blur', () => {
            requestAnimationFrame(() => {
                if (active && document.activeElement === query('.tbz-media iframe')) closePanel();
            });
        });
        dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
        dialog.addEventListener('close', () => { if (!dialog.open && active) close(); });
        document.addEventListener('fullscreenchange', () => {
            const request = active?.fullscreenRequest;
            if (request && nativeFullscreen()) request.enteredNative = true;
            else if (request?.enteredNative) exitCinema(active);
            syncFullscreen();
        });
        matchMedia('(orientation: portrait)').addEventListener('change', syncPlayerViewport);
        window.addEventListener('orientationchange', syncPlayerViewport);
        window.addEventListener('resize', syncPlayerViewport);
        window.visualViewport?.addEventListener('resize', syncPlayerViewport);
        window.visualViewport?.addEventListener('scroll', syncPlayerViewport);
        dialog.addEventListener('keydown', keydown);
        dialog.addEventListener('pointermove', event => {
            if (event.pointerType !== 'touch' && !active?.hudHiddenByTap) reveal();
        });
        dialog.addEventListener('focusin', event => {
            if (event.target.closest('.tbz-viewport-controls')) reveal();
        });
        dialog.addEventListener('pointerup', swipeToClose);
        dialog.addEventListener('pointercancel', () => { touchStart = null; });
        dialog.addEventListener('pointerdown', event => {
            if (event.pointerType === 'touch' && event.target.closest('.tbz-stage')) touchStart = [event.clientX, event.clientY];
            else touchStart = null;
        });
        dialog.addEventListener('contextmenu', event => {
            if (!event.target.closest('.tbz-stage')) return;
            event.preventDefault();
            perform('stats');
        });
        const slider = query('.tbz-seek');
        let seekPointer;
        let lastDetent;
        const detent = fraction => {
            let marker = -1;
            active?.pulses?.forEach((row, i) => { if (row.start <= fraction * active.duration) marker = i; });
            if (lastDetent !== undefined && marker !== lastDetent) haptic();
            lastDetent = marker;
        };
        const fractionAt = event => {
            const box = slider.getBoundingClientRect();
            const rotated = dialog.classList.contains('tbz-cinema-rotated');
            const offset = rotated ? event.clientY - box.top : event.clientX - box.left;
            return Math.max(0, Math.min(1, offset / (rotated ? box.height : box.width)));
        };
        slider.addEventListener('pointerdown', event => {
            if (slider.disabled || seekPointer !== undefined || event.button !== 0) return;
            event.preventDefault();
            seekPointer = event.pointerId;
            slider.setPointerCapture(seekPointer);
            slider.focus({ preventScroll: true });
            isSeeking = true;
            reveal();
            const fraction = fractionAt(event);
            lastDetent = undefined;
            detent(fraction);
            slider.value = fraction * 100;
            showPreview(fraction);
        });
        slider.addEventListener('pointermove', event => {
            if (active?.duration && (seekPointer === undefined || seekPointer === event.pointerId)) {
                const fraction = fractionAt(event);
                if (isSeeking) { detent(fraction); slider.value = fraction * 100; }
                showPreview(fraction);
            }
        });
        slider.addEventListener('pointerup', event => {
            if (seekPointer !== event.pointerId) return;
            seek(fractionAt(event) * (active?.duration || 0), true);
        });
        slider.addEventListener('lostpointercapture', () => {
            seekPointer = undefined;
            isSeeking = false;
            query('.tbz-preview').hidden = true;
            reveal();
        });
        slider.addEventListener('pointerleave', () => { if (!isSeeking) query('.tbz-preview').hidden = true; });
        slider.addEventListener('input', () => showPreview(Number(slider.value) / 100));
        slider.addEventListener('change', () => {
            seek(Number(slider.value) / 100 * (active?.duration || 0));
            isSeeking = false;
            query('.tbz-preview').hidden = true;
        });
        query('.tbz-volume').addEventListener('input', event => active?.engine?.volume(Number(event.target.value) / 100));
        for (const [name, initial] of [['glow', true], ['loop', false], ['next', false]]) {
            const input = query('.tbz-' + name + '-input');
            try { input.checked = (localStorage.getItem('tbz-player:' + name) ?? (initial ? '1' : '0')) === '1'; }
            catch { input.checked = initial; }
            input.addEventListener('change', () => {
                haptic();
                reveal();
                try { localStorage.setItem('tbz-player:' + name, input.checked ? '1' : '0'); } catch {}
                if (name === 'glow' && active) updateAura(active);
                if (name === 'loop') active?.engine?.setLoop?.(input.checked);
                if ((name === 'next' && !input.checked) || (name === 'loop' && input.checked)) cancelNext();
            });
        }
    }

    function reveal() {
        if (!active) return;
        active.hudHiddenByTap = false;
        dialog.classList.remove('hud-hidden');
        query('.tbz-viewport-controls').inert = false;
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
            if (active?.playing && !isSeeking) hideHud();
        }, 3000);
    }

    function hideHud(byTap = false) {
        clearTimeout(idleTimer);
        active.hudHiddenByTap = byTap;
        const overlay = query('.tbz-viewport-controls');
        if (overlay.contains(document.activeElement)) query('.tbz-stage').focus({ preventScroll: true });
        overlay.inert = true;
        dialog.classList.add('hud-hidden');
        query('.tbz-preview').hidden = true;
    }

    function status(text, youtube = '', vimeo = '') {
        const node = query('.tbz-message');
        node.querySelector('p').textContent = text;
        const link = node.querySelector('a');
        if (youtube || vimeo) {
            link.href = youtube ? 'https://www.youtube.com/watch?v=' + youtube : 'https://vimeo.com/' + vimeo;
            link.textContent = youtube ? 'Watch on YouTube ↗' : 'Watch on Vimeo ↗';
        }
        link.hidden = !youtube && !vimeo;
        node.hidden = !text;
    }

    function openSource(link, session) {
        const url = new URL(link.href);
        if (url.hostname === 'www.youtube.com') {
            const position = Math.floor(value(session.engine?.read().time ?? session.time));
            if (position > 0) url.searchParams.set('t', position + 's');
            else url.searchParams.delete('t');
            link.href = url.href;
        }
        session.engine?.pause();
    }

    function notice(text) {
        const node = query('.tbz-notice');
        node.textContent = text;
        node.hidden = !text;
    }

    function showPreview(fraction) {
        if (!active?.duration) return;
        const time = active.duration * fraction;
        const chapter = [...(active.pulses || [])].reverse().find(item => item.start <= time);
        const preview = query('.tbz-preview');
        const frameLabel = isSeeking && active.engine?.frameDuration?.() ? '.' + String(Math.floor(time % 1 * 100)).padStart(2, '0') : '';
        preview.querySelector('span').textContent = stamp(time) + frameLabel + (chapter ? ' · ' + chapter.title : '');
        preview.style.left = (Math.max(.10, Math.min(.90, fraction)) * 100) + '%';
        preview.hidden = false;
        active.engine?.cinema?.preview(time);
    }

    function readResume(key) {
        try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
    }

    function saveResume(session, force = false) {
        if (!session.duration || !session.key || !session.started) return;
        const now = Date.now();
        if (!force && now - session.lastSaved < 12000) return;
        session.lastSaved = now;
        const saved = session.time > 10 && session.time < session.duration * .95 ? Math.floor(session.time) : 0;
        if (session.saved === saved) return;
        session.saved = saved;
        const record = { seconds: saved, updated: now };
        try { localStorage.setItem(session.key, JSON.stringify(record)); } catch {}
        if (session.sync && config.nonce) {
            fetch(endpoint('resume/' + session.data.id), {
                method: 'POST', headers: { 'X-WP-Nonce': config.nonce, 'Content-Type': 'application/json' },
                body: JSON.stringify(record), keepalive: true,
            }).catch(() => {});
        }
    }

    function teardown(session) {
        cancelAnimationFrame(session.tick);
        clearTimeout(session.stall);
        clearTimeout(session.retry);
        const engine = session.engine;
        session.engine = null;
        engine?.destroy();
        if (engine?.cinema) {
            tabOptions('.tbz-picture-mode', grades, 'off', true);
            const gradeNote = query('.tbz-grade-note');
            gradeNote.hidden = false;
            gradeNote.textContent = 'Available on compatible direct streams.';
        }
        query('.tbz-energy').hidden = true;
        query('.tbz-audio-tip').hidden = true;
        if (session.earlyVideo) {
            session.earlyVideo.pause();
            session.earlyVideo.removeAttribute('src');
            session.earlyVideo.load();
            session.earlyVideo = null;
        }
        dialog.classList.remove('tbz-youtube-scrim');
        query('.tbz-media').replaceChildren();
        dialog.classList.remove('tbz-has-frame');
        for (const name of ['.tbz-preview canvas', '.tbz-grade-cues', '.tbz-format']) query(name).hidden = true;
    }

    const isIOSWebKit = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let viewportFrame = 0;

    function syncPlayerViewport() {
        if (viewportFrame || !dialog?.open) return;
        viewportFrame = requestAnimationFrame(() => {
            viewportFrame = 0;
            if (!active || !dialog.open) return;
            const overlay = query('.tbz-viewport-controls');
            const viewport = window.visualViewport;
            const x = viewport?.offsetLeft ?? 0;
            const y = viewport?.offsetTop ?? 0;
            const width = viewport?.width || innerWidth;
            const height = viewport?.height || innerHeight;
            if (dialog.classList.contains('ios-pseudo-fullscreen')) {
                dialog.style.setProperty('--tbz-ios-width', width + 'px');
                dialog.style.setProperty('--tbz-ios-height', height + 'px');
                dialog.style.setProperty('--tbz-ios-top', y + 'px');
                dialog.style.setProperty('--tbz-ios-left', x + 'px');
            }
            const rotated = fullscreenActive() && !active.iosFullscreen &&
                !active.fullscreenRequest && !nativeFullscreen() &&
                (isIOSWebKit || innerWidth <= 767) && innerHeight > innerWidth;
            dialog.classList.toggle('tbz-cinema-rotated', rotated);
            const bounds = dialog.getBoundingClientRect();
            const top = Math.max(0, y - bounds.top);
            const right = Math.max(0, bounds.right - x - width);
            const bottom = Math.max(0, bounds.bottom - y - height);
            const left = Math.max(0, x - bounds.left);
            const insets = rotated ? [right, bottom, left, top] : [top, right, bottom, left];
            overlay.style.inset = insets.map(edge => Math.ceil(edge) + 'px').join(' ');
            applyCinemaLens(query('.tbz-lens-mode').dataset.value);
        });
    }

    function lockPlayerCanvas(session) {
        const root = document.documentElement;
        if (isIOSWebKit) window.scrollTo(0, 1);
        const style = document.createElement('style');
        style.textContent = `
            html:root.tbz-player-root,
            html:root.tbz-player-root body,
            html:root.tbz-player-root :is(#page,.site,main) {
                background: #000 !important;
                background-color: #000 !important;
                overflow: hidden !important;
                height: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
                overscroll-behavior: none;
            }`;
        document.head.append(style);
        session.canvasStyle = style;
        root.classList.add('tbz-player-root');
        if (isIOSWebKit) {
            root.style.setProperty('--tbz-page-top', -session.scrollBefore[1] + 'px');
            root.style.setProperty('--tbz-page-left', -session.scrollBefore[0] + 'px');
            root.classList.add('tbz-ios-root');
        }
        session.themeColors = [...document.querySelectorAll('meta[name="theme-color"]')]
            .map(meta => [meta, meta.getAttribute('content')]);
        if (!session.themeColors.length) {
            const theme = document.createElement('meta');
            theme.name = 'theme-color';
            document.head.prepend(theme);
            session.theme = theme;
        }
        for (const [meta] of session.themeColors) meta.content = '#000000';
        if (session.theme) session.theme.content = '#000000';
    }

    function close() {
        if (!active) return;
        const session = active;
        cancelNext();
        session.disposeAura?.();
        session.lensAnimations?.forEach(animation => animation.cancel());
        active = null;
        session.abort.abort();
        saveResume(session, true);
        exitCinema(session);
        teardown(session);
        clearTimeout(idleTimer);
        isSeeking = false;
        lastTap = null;
        touchStart = null;
        query('.tbz-preview').hidden = true;
        setPanel();
        if (dialog.open) dialog.close();
        const root = document.documentElement;
        root.classList.remove('tbz-player-root', 'tbz-ios-root');
        root.style.removeProperty('--tbz-page-top');
        root.style.removeProperty('--tbz-page-left');
        session.canvasStyle?.remove();
        for (const [meta, content] of session.themeColors || []) {
            if (content === null) meta.removeAttribute('content');
            else meta.content = content;
        }
        session.theme?.remove();
        window.scrollTo({ left: session.scrollBefore[0], top: session.scrollBefore[1], behavior: 'instant' });
        session.trigger.focus({ preventScroll: true });
    }

    function xrayTrigger() {
        return query('.tbz-dock [data-action="xray"]');
    }

    function setPanel(name = null) {
        activeDrawer = name === 'stats' ? null : name;
        for (const panel of ['settings', 'xray', 'stats']) {
            query('.tbz-' + panel).hidden = panel !== name;
        }
        for (const control of dialog.querySelectorAll('[data-action="settings"], .tbz-hud [data-action="xray"]')) {
            control.setAttribute('aria-expanded', String(control.dataset.action === name));
        }
    }

    function closePanel(restoreFocus = false) {
        const opened = activeDrawer || (!query('.tbz-stats').hidden ? 'stats' : null);
        if (!opened) return false;
        setPanel();
        if (restoreFocus) (opened === 'xray' ? xrayTrigger() : query('.tbz-controls [data-action="settings"]')).focus();
        return true;
    }

    function dismiss() {
        if (closePanel(true)) reveal();
        else if (active && fullscreenActive()) toggleFullscreen(active);
        else close();
    }

    function nativeFullscreen() {
        return Boolean(document.fullscreenElement && dialog.contains(document.fullscreenElement));
    }

    function fullscreenActive() {
        return dialog.classList.contains('tbz-is-fullscreen');
    }

    function syncFullscreen() {
        const expanded = fullscreenActive();
        dialog.classList.toggle('ios-pseudo-fullscreen', expanded && isIOSWebKit && !active?.iosFullscreen);
        if (!expanded || active?.iosFullscreen) dialog.classList.remove('tbz-cinema-rotated');
        const control = query('[data-action="fullscreen"]');
        const label = expanded ? 'Exit fullscreen' : 'Fullscreen';
        control.setAttribute('aria-label', label);
        control.setAttribute('aria-pressed', String(expanded));
        control.title = label;
        control.innerHTML = icon(expanded ? 'compress' : 'fullscreen');
        syncPlayerViewport();
    }

    function exitCinema(session) {
        const video = releaseIOSFullscreen(session);
        if (video?.webkitDisplayingFullscreen || video?.webkitPresentationMode === 'fullscreen') {
            try { video.webkitExitFullscreen?.(); } catch {}
        }
        dialog.classList.remove('tbz-is-fullscreen');
        session.fullscreenRequest = null;
        if (nativeFullscreen()) document.exitFullscreen()?.catch(() => {});
        syncFullscreen();
    }

    function releaseIOSFullscreen(session) {
        const entry = session.iosFullscreen;
        if (!entry) return null;
        session.iosFullscreen = null;
        clearTimeout(entry.timer);
        entry.video.removeEventListener('webkitbeginfullscreen', entry.begin);
        entry.video.removeEventListener('webkitendfullscreen', entry.end);
        return entry.video;
    }

    function enterIOSVideoFullscreen(session, video) {
        if (!video?.webkitEnterFullscreen || !video.readyState || video.webkitSupportsFullscreen === false) return;
        const entry = {
            video,
            begin: () => { entry.entered = true; clearTimeout(entry.timer); },
            end: () => { if (active === session && session.iosFullscreen === entry) exitCinema(session); },
        };
        session.iosFullscreen = entry;
        video.addEventListener('webkitbeginfullscreen', entry.begin, { once: true });
        video.addEventListener('webkitendfullscreen', entry.end, { once: true });
        try { video.webkitEnterFullscreen(); }
        catch { releaseIOSFullscreen(session); return; }
        if (!entry.entered) entry.timer = setTimeout(() => {
            if (active !== session || session.iosFullscreen !== entry ||
                video.webkitDisplayingFullscreen || video.webkitPresentationMode === 'fullscreen') return;
            releaseIOSFullscreen(session);
            syncFullscreen();
        }, 800);
    }

    function toggleFullscreen(session) {
        if (fullscreenActive()) {
            exitCinema(session);
            return;
        }
        dialog.classList.add('tbz-is-fullscreen');
        const wrap = query('.tbz-player-wrap');
        if (isIOSWebKit) {
            const video = query('.tbz-media video');
            // Native iPhone video can show a black frame if it enters fullscreen paused.
            if (video?.paused && video.webkitSupportsFullscreen !== false && video.webkitEnterFullscreen && video.readyState) {
                if (session.engine) session.engine.play();
                else video.play()?.catch(() => {});
            }
            enterIOSVideoFullscreen(session, video);
            syncFullscreen();
            return;
        }
        if (!wrap.requestFullscreen) {
            syncFullscreen();
            return;
        }
        const request = {};
        session.fullscreenRequest = request;
        syncFullscreen();
        const usePageFullscreen = () => {
            if (session.fullscreenRequest !== request) return;
            session.fullscreenRequest = null;
            syncFullscreen();
        };
        try {
            wrap.requestFullscreen().then(() => {
                if (session.fullscreenRequest !== request && document.fullscreenElement === wrap && !active?.fullscreenRequest) {
                    document.exitFullscreen()?.catch(() => {});
                }
            }).catch(usePageFullscreen);
        } catch { usePageFullscreen(); }
    }

    function toggle() {
        if (!active?.engine) return;
        if (active.playing) active.engine.pause();
        else {
            closePanel();
            active.engine.play();
        }
    }

    function seek(time, alignFrame = false) {
        if (!active?.duration) return;
        cancelNext();
        const interval = alignFrame && active.engine?.frameDuration?.();
        if (interval) time = Math.round(time / interval) * interval;
        active.engine?.seek(Math.max(0, Math.min(time, active.duration)));
    }

    function seekBy(seconds, alignFrame = false) {
        const engine = active?.engine;
        if (!engine) return;
        const now = engine.clock?.() ?? engine.read().time ?? active.time;
        seek(now + seconds, alignFrame);
    }

    function selectOption(group, value) {
        group.dataset.value = value;
        for (const item of group.children) item.setAttribute('aria-pressed', String(item.dataset.value === String(value)));
    }

    function tabOptions(selector, list, preferred = '', disabled = false) {
        const group = query(selector);
        group.replaceChildren();
        for (const [value, label] of list) {
            const choice = build('button', label, group);
            choice.type = 'button';
            choice.dataset.value = value;
            choice.disabled = disabled;
        }
        selectOption(group, preferred);
        group.parentElement.hidden = !list.length;
    }

    function fitAspect(width, height, ratio) {
        if (width / height > ratio) return { width: height * ratio, height };
        return { width, height: width / ratio };
    }

    function applyCinemaLens(ratioMode, animate = false) {
        const stage = query('.tbz-stage');
        const width = stage.clientWidth;
        const height = stage.clientHeight;
        if (!active || !width || !height) return;

        const frame = query('.tbz-video-wrap');
        const glow = query('#tbz-music-border');
        const video = frame.querySelector('video');
        const embed = frame.querySelector('iframe');
        const videoRatio = video?.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
        const targetRatio = ratioMode === 'fill' ? width / height : lensRatios[ratioMode];
        const source = fitAspect(width, height, videoRatio);
        const aperture = targetRatio ? fitAspect(width, height, targetRatio) : source;
        const scale = Math.max(aperture.width / source.width, aperture.height / source.height);
        const horizontal = (width - aperture.width) / 2;
        const vertical = (height - aperture.height) / 2;

        const movements = [];
        if (animate && !reducedMotion.matches) {
            if (embed) movements.push([frame, 'clipPath']);
            if (!glow.hidden) movements.push([glow, 'inset']);
            for (const surface of frame.children) {
                movements.push([surface, 'transform']);
                if (surface !== embed) movements.push([surface, 'clipPath']);
            }
        }
        const before = movements.map(([node, property]) => getComputedStyle(node)[property]);
        active.lensAnimations?.forEach(animation => animation.cancel());
        active.lensAnimations = [];

        if (targetRatio) dialog.dataset.tbzLens = ratioMode;
        else dialog.removeAttribute('data-tbz-lens');
        frame.style.setProperty('--tbz-lens-scale', scale);
        // Native media carries its matte before scaling; embeds are cropped by their stationary wrapper.
        const nativeMatte = targetRatio
            ? `inset(${50 * (1 - aperture.height / (height * scale))}% ${50 * (1 - aperture.width / (width * scale))}%)`
            : 'none';
        frame.style.setProperty('--tbz-video-matte', nativeMatte);
        frame.style.clipPath = embed
            ? `inset(${100 * vertical / height}% ${100 * horizontal / width}%)`
            : 'none';
        if (embed) {
            const extraHeight = embed.classList.contains('tbz-youtube-frame') ? 144 : source.height * .18;
            frame.style.setProperty('--tbz-embed-width', source.width + 'px');
            frame.style.setProperty('--tbz-embed-height', source.height + extraHeight + 'px');
        }

        const x = stage.offsetLeft + horizontal;
        const y = stage.offsetTop + vertical;
        const wrap = stage.parentElement;
        glow.style.inset = [y, wrap.clientWidth - x - aperture.width,
            wrap.clientHeight - y - aperture.height, x].map(edge => edge + 'px').join(' ');

        movements.forEach(([node, property], index) => {
            const end = getComputedStyle(node)[property];
            if (before[index] === end) return;
            const animatable = value => property === 'clipPath' && value === 'none' ? 'inset(0%)' : value;
            active.lensAnimations.push(node.animate(
                [{ [property]: animatable(before[index]) }, { [property]: animatable(end) }],
                { duration: 350, easing: 'cubic-bezier(0.22,1,0.36,1)' }
            ));
        });
    }

    function chooseOption(choice) {
        if (!active) return;
        reveal();
        const engine = active.engine;
        const group = choice.parentElement;
        const value = choice.dataset.value;
        if (group.classList.contains('tbz-lens-mode')) {
            selectOption(group, value);
            applyCinemaLens(value, true);
            return;
        }
        if (group.classList.contains('tbz-music-mode')) {
            selectOption(group, value);
            try { localStorage.setItem('tbz-player:music-border', value); } catch {}
            updateAura(active);
            return;
        }
        if (group.classList.contains('tbz-enhance-mode') && !engine?.cinema) {
            selectOption(group, 'standard');
            notice('Acoustic processing is available for direct streams.');
            return;
        }
        if (!engine) return;
        if (group.classList.contains('tbz-speed')) {
            engine.rate(Number(value));
            return;
        }
        const callbacks = {
            'tbz-quality': () => engine.quality?.(Number(value)),
            'tbz-chapters': () => seek(Number(value)),
            'tbz-audio': () => engine.audio?.(Number(value)),
            'tbz-enhance-mode': () => engine.cinema?.enhance(value),
            'tbz-picture-mode': () => engine.cinema?.picture(value),
        };
        selectOption(group, value);
        callbacks[group.classList[1]]?.();
    }

    function displayRate(session, rate) {
        if (active === session) selectOption(query('.tbz-speed'), rate);
    }

    function displayCaptions(session, enabled) {
        if (active === session) query('.tbz-settings [data-action="cc"]').setAttribute('aria-pressed', String(enabled));
    }

    function playbackControls(session, qualities = [], rates = speeds, qualitySelection = -1, readOnlyQuality = false) {
        const speedOptions = (session.engine?.kind === 'youtube' ? rates : speeds).map(speed => [speed, speed + 'x']);
        tabOptions('.tbz-speed', speedOptions, query('.tbz-speed').dataset.value || 1);
        for (const pill of query('.tbz-speed').children) pill.disabled = !rates.includes(Number(pill.dataset.value));
        tabOptions('.tbz-quality', qualities, qualitySelection, readOnlyQuality);
        tabOptions('.tbz-chapters', (session.data.chapters || []).map(item => [item.start, item.title]));
        query('.tbz-settings [data-action="cc"]').hidden = !['youtube', 'vimeo'].includes(session.engine?.kind) &&
            !session.data.subtitles && !session.engine?.hasCaptions?.();
        query('.tbz-settings [data-action="pip"]').hidden = !session.engine?.pip;
        query('.tbz-settings [data-action="airplay"]').hidden = !session.engine?.airplay;
    }

    function perform(action) {
        if (!active) return;
        const engine = active.engine;
        if (action === 'close') return close();
        if (action === 'play') {
            if (isIOSWebKit && !active.playing) window.scrollTo(0, 1);
            cancelNext();
            toggle();
        }
        if (action === 'next') playNext();
        if (action === 'cancel-next') cancelNext();
        if (action === 'back') seekBy(-10);
        if (action === 'forward') seekBy(10);
        if (action === 'back5') seekBy(-5);
        if (action === 'forward5') seekBy(5);
        if (action === 'mute') {
            const audio = engine?.read();
            if (active.audioPrompt || audio?.muted || audio?.volume === 0) engine?.unmute?.();
            else engine?.mute();
            update(active);
        }
        if (action === 'cc') engine?.captions();
        if (action === 'pip') engine?.pip?.();
        if (action === 'airplay') engine?.airplay?.();
        if (action === 'skip') seek(active.skip?.end);
        if (action === 'fullscreen') toggleFullscreen(active);
        if (action === 'settings') {
            const settings = query('.tbz-settings');
            if (settings.hidden) {
                setPanel('settings');
                settings.scrollTop = 0;
                settings.querySelector('.tbz-option-group:not([hidden]) button:not(:disabled), :scope > button:not([hidden]), :scope > a:not([hidden])')?.focus({ preventScroll: true });
            } else closePanel(true);
        }
        if (action === 'xray' && !xrayTrigger().hidden) {
            const panel = query('.tbz-xray');
            if (panel.hidden) {
                setPanel('xray');
                engine?.pause();
                renderXray();
                panel.querySelector('[data-action="xray"]').focus();
            } else closePanel(true);
        }
        if (action === 'stats') {
            const panel = query('.tbz-stats');
            if (panel.hidden) {
                setPanel('stats');
                renderStats();
                panel.querySelector('button').focus();
            } else closePanel(true);
        }
        reveal();
    }

    function keydown(event) {
        reveal();
        if (event.key === 'Escape') {
            event.preventDefault();
            dismiss();
            return;
        }
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            event.target.closest('input, textarea, [contenteditable]') ||
            (event.key === ' ' && event.target.closest('button, a'))) return;
        const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
        if (shortcuts[key]) {
            event.preventDefault();
            perform(shortcuts[key]);
        } else if ((key === ',' || key === '.') && !active?.playing && active?.engine?.frameDuration?.()) {
            event.preventDefault();
            seekBy((key === '.' ? 1 : -1) * active.engine.frameDuration(), true);
        } else if (/^[0-9]$/.test(key) && active?.duration) {
            event.preventDefault();
            seek(active.duration * Number(key) / 10);
        }
    }

    function swipeToClose(event) {
        if (!active || event.pointerType !== 'touch' || !touchStart || !event.target.closest('.tbz-stage')) return;
        const rotated = dialog.classList.contains('tbz-cinema-rotated');
        const dx = event.clientX - touchStart[0];
        const dy = event.clientY - touchStart[1];
        if ((rotated ? -dx : dy) > 90 && Math.abs(rotated ? dy : dx) < 80) return close();
    }

    function tapStage(event) {
        if (!active) return;
        if (event.pointerType === 'touch' || touchStart) {
            touchStart = null;
            const box = query('.tbz-stage').getBoundingClientRect();
            const rotated = dialog.classList.contains('tbz-cinema-rotated');
            const left = rotated ? event.clientY < box.top + box.height / 2 : event.clientX < box.left + box.width / 2;
            const now = performance.now();
            if (lastTap?.left === left && now - lastTap.time < 320) {
                seekBy(left ? -10 : 10);
                lastTap = null;
                reveal();
                return;
            }
            lastTap = { left, time: now };
        }
        if (dialog.classList.contains('hud-hidden')) reveal();
        else hideHud(true);
    }

    function build(tag, text, parent) {
        const el = document.createElement(tag);
        if (text) el.textContent = text;
        parent?.append(el);
        return el;
    }

    function detailsList(values, container) {
        const list = build('dl', '', container);
        for (const [key, val] of Object.entries(values)) {
            if (!val && val !== 0) continue;
            build('dt', key, list);
            build('dd', String(val), list);
        }
    }

    function renderXray() {
        if (!active) return;
        const { data, time } = active;
        const container = query('.tbz-xray-content');
        const scene = [...(data.chapters || [])].reverse().find(row => row.start <= time && (!row.end || time < row.end));
        const signature = JSON.stringify([active.pulses, scene?.title, (data.songs || []).filter(song => song.start <= time && song.end > time).map(song => song.title)]);
        if (container.dataset.signature === signature) return;
        container.dataset.signature = signature;
        container.replaceChildren();
        if (active.pulses?.length) {
            const section = build('section', '', container);
            build('h4', 'Scene Pulse', section);
            const chips = build('div', '', section);
            chips.className = 'tbz-pills tbz-scene-chips';
            for (const marker of active.pulses) {
                const chip = build('button', stamp(marker.start) + ' · ' + marker.title, chips);
                chip.type = 'button';
                chip.addEventListener('click', () => { haptic(); seek(marker.start, true); });
            }
        }
        const sceneCast = new Map((scene?.cast || []).map(entry => {
            const person = typeof entry === 'string' ? { name: entry } : entry;
            return [person.name.toLowerCase(), person];
        }));
        const people = data.cast || [];
        if (people.length || sceneCast.size) {
            const section = build('section', '', container);
            build('h4', sceneCast.size ? 'In this scene' : 'Cast & stars', section);
            const list = build('ul', '', section);
            list.className = 'tbz-cast';
            const byName = new Map(people.map(person => [person.name.toLowerCase(), person]));
            const displayed = sceneCast.size ? [...sceneCast].map(([name, person]) => ({ ...byName.get(name), ...person })) : people;
            for (const person of displayed) {
                const item = build('li', '', list);
                const link = person.url && mediaLink(person.url, /.*/) ? build('a', '', item) : build('span', '', item);
                if (link.tagName === 'A') link.href = person.url;
                if (person.image && mediaLink(person.image, /.*/)) {
                    const portrait = build('img', '', link);
                    portrait.src = person.image;
                    portrait.alt = '';
                    portrait.addEventListener('error', () => portrait.remove(), { once: true });
                }
                build('span', person.name + (person.character ? ' · ' + person.character : ''), link);
            }
        }
        if (data.songs?.length) {
            const section = build('section', '', container);
            build('h4', 'Music & songs', section);
            const list = build('ul', '', section);
            for (const song of [...data.songs].sort((a, b) => Number(b.start <= time && b.end > time) - Number(a.start <= time && a.end > time))) {
                const item = build('li', '', list);
                const current = song.start <= time && song.end > time;
                build('strong', song.title + (current ? ' · In this scene' : ''), item);
                const credits = [song.singer && 'Singer · ' + song.singer, song.music_director && 'Music · ' + song.music_director,
                    song.lyricist && 'Lyrics · ' + song.lyricist].filter(Boolean);
                if (credits.length) build('p', credits.join(' / '), item);
                if (Number.isFinite(song.start)) {
                    const jump = build('button', 'Jump to ' + stamp(song.start), item);
                    jump.type = 'button';
                    jump.addEventListener('click', () => seek(song.start));
                }
            }
        }
        if (data.trivia?.length || Object.keys(data.details || {}).length) {
            const section = build('section', '', container);
            build('h4', 'Trivia & info', section);
            if (Object.keys(data.details || {}).length) detailsList(data.details, section);
            for (const paragraph of data.trivia || []) build('p', paragraph, section);
        }
    }

    function renderStats() {
        const stats = active?.engine?.stats();
        const list = query('.tbz-stats dl');
        const container = list.parentElement;
        const replacement = document.createElement('div');
        detailsList({
            ...(stats || { Engine: 'Waiting for media' }),
            FPS: stats?.FPS || 'Unavailable',
            'Display refresh rate': active?.refreshMs ? '≈ ' + Math.round(1000 / active.refreshMs) + ' Hz' : '',
            'Shader mode': active?.engine?.cinema?.shaderMode() || 'Off · raw video',
            'Audio DSP': active?.engine?.cinema?.audioMode() || 'Studio Original',
        }, replacement);
        list.replaceWith(replacement.firstElementChild);
    }

    function update(session) {
        if (active !== session || !session.engine) return;
        const data = session.engine.read();
        session.time = Math.max(0, value(data.time));
        const oldDuration = session.duration;
        session.duration = value(data.duration);
        if (session.playing !== data.playing) {
            session.playing = data.playing;
            dialog.classList.toggle('tbz-playing', session.playing);
            if (session.playing) {
                session.started = true;
                if (activeDrawer === 'xray') setPanel();
            } else if (session.started) {
                saveResume(session, true);
                if (data.paused && !isSeeking && activeDrawer === null && query('.tbz-stats').hidden &&
                    query('.tbz-auto-xray-input').checked && !xrayTrigger().hidden) {
                    setPanel('xray');
                    renderXray();
                }
            }
            if (!session.hudHiddenByTap) reveal();
        }
        if (session.time > session.progress + 2) {
            session.progress = session.time;
            session.attempts = 0;
            clearTimeout(session.retry);
            session.retrying = false;
        }
        if (oldDuration !== session.duration) renderMarkers(session);
        const fraction = session.duration ? session.time / session.duration : 0;
        if (!isSeeking) query('.tbz-seek').value = fraction * 100;
        query('.tbz-seek').disabled = !session.duration;
        query('.tbz-seek').setAttribute('aria-valuetext', stamp(session.time) + ' of ' + stamp(session.duration));
        session.buffered = Math.min(1, value(data.buffered) / (session.duration || 1));

        const mute = query('.tbz-controls [data-action="mute"]');
        const silent = session.audioPrompt || data.muted || !data.volume;
        query('.tbz-audio-tip').hidden = !(session.playing &&
            (session.audioPrompt || (session.engine.kind === 'youtube' && data.muted && session.audioPreference?.muted !== true)));
        const muteLabel = silent ? 'Unmute' : 'Mute';
        if (mute.getAttribute('aria-label') !== muteLabel) {
            mute.setAttribute('aria-label', muteLabel);
            mute.title = muteLabel;
            mute.innerHTML = icon(silent ? 'muted' : 'speaker');
        }
        if (document.activeElement !== query('.tbz-volume')) query('.tbz-volume').value = data.volume * 100;
        dialog.querySelectorAll('[data-action="play"]').forEach(control => {
            const label = session.playing ? 'Pause' : 'Play';
            if (control.getAttribute('aria-label') === label) return;
            control.setAttribute('aria-label', label);
            control.innerHTML = icon(session.playing ? 'pause' : 'play');
        });
        const windows = [...(session.data.chapters || []).filter(row => row.type && row.end)];
        if (session.data.intro > 0) windows.unshift({ start: 0, end: session.data.intro, type: 'intro' });
        session.skip = windows.find(row => row.start <= session.time && session.time < row.end && row.end < session.duration);
        const skip = query('[data-action="skip"]');
        skip.hidden = !session.skip;
        if (session.skip) {
            skip.textContent = 'Skip ' + session.skip.type;
            skip.setAttribute('aria-label', skip.textContent);
        }
        if (!query('.tbz-xray').hidden) renderXray();
        if (!query('.tbz-stats').hidden) renderStats();
        saveResume(session);
    }

    function startTicker(session) {
        const played = query('.tbz-played');
        const buffered = query('.tbz-buffer');
        const seekControl = query('.tbz-seek');
        const timecode = query('.tbz-time');
        const energy = query('.tbz-energy');
        let renderedPlayed = -1;
        let renderedBuffer = -1;
        let renderedTime = '';
        let lastFrame = 0;
        let lastUpdate = -Infinity;

        function frame(now) {
            if (active !== session || !session.engine) return;
            const delta = now - lastFrame;
            if (lastFrame && delta >= 4 && delta <= 35) {
                session.refreshMs = session.refreshMs ? session.refreshMs * .94 + delta * .06 : delta;
            }
            lastFrame = now;
            if (now - lastUpdate >= 225) {
                update(session);
                lastUpdate = now;
            }
            const time = session.engine.clock?.() ?? session.time;
            const fraction = session.duration ? Math.max(0, Math.min(1, time / session.duration)) : 0;
            if (fraction !== renderedPlayed) {
                renderedPlayed = fraction;
                played.style.transform = 'scaleX(' + fraction + ')';
                energy.style.clipPath = 'inset(0 ' + (100 - fraction * 100) + '% 0 0)';
                if (!isSeeking) seekControl.value = fraction * 100;
            }
            if (session.buffered !== renderedBuffer) {
                renderedBuffer = session.buffered;
                buffered.style.transform = 'scaleX(' + (session.buffered || 0) + ')';
            }
            const display = stamp(time) + ' / ' + stamp(session.duration);
            if (display !== renderedTime) {
                renderedTime = display;
                timecode.textContent = display;
            }
            session.engine.cinema?.energy(now);
            session.engine.cinema?.render();
            session.tick = requestAnimationFrame(frame);
        }
        session.tick = requestAnimationFrame(frame);
    }

    function renderMarkers(session) {
        const markers = query('.tbz-markers');
        markers.replaceChildren();
        const chapters = (session.data.chapters || []).filter(row => row.start >= 0 && row.start < session.duration);
        const startTimes = [0, .24, .52, .79];
        const sections = ['Opening', 'Build-up', 'Midpoint', 'Finale'];
        session.pulses = chapters.length ? chapters : !session.duration ? [] : startTimes.map((portion, index) => ({
            start: portion * session.duration, title: sections[index],
        }));
        for (const row of session.pulses) {
            if (row.start > 0) build('i', '', markers).style.left = (100 * row.start / session.duration) + '%';
        }
    }

    function unavailable(session, temporary = false) {
        if (active !== session) return;
        teardown(session);
        session.playing = false;
        dialog.classList.remove('tbz-playing', 'tbz-youtube');
        dialog.classList.add('tbz-empty');
        status(temporary ? 'Stream temporarily unavailable.' : 'Official stream coming soon — check back shortly.', session.data.youtube, session.data.vimeo);
        reveal();
    }

    function retry(session, reload) {
        if (active !== session || session.retrying) return;
        if (session.attempts >= 3) {
            cancelNext();
            if ((session.data.youtube || session.data.vimeo) && !['youtube', 'vimeo'].includes(session.engine?.kind)) {
                teardown(session);
                startFallbackTrailer(session);
            } else unavailable(session, true);
            return;
        }
        const wait = 750 * 2 ** session.attempts++;
        session.retrying = true;
        const at = session.time;
        notice('Reconnecting…');
        session.retry = setTimeout(() => {
            session.retrying = false;
            if (active === session) {
                try {
                    reload(at, session.attempts);
                } catch {
                    retry(session, reload);
                }
            }
        }, wait);
    }

    function watchBuffer(session, change, retryMedia) {
        if (change !== 'waiting') {
            clearTimeout(session.stall);
            session.stall = null;
        } else if (!session.stall) {
            session.stall = setTimeout(() => {
                session.stall = null;
                retry(session, retryMedia);
            }, 6000);
        }
    }

    function enhanceNative(session, video, stream, Hls) {
        const preview = query('.tbz-preview');
        const shot = preview.querySelector('canvas');
        shot.width = 160;
        const sample = document.createElement('canvas');
        sample.width = sample.height = 8;
        const sampleContext = sample.getContext('2d', { willReadFrequently: true });
        const enhanceOption = query('.tbz-enhance');
        const enhanceMode = query('.tbz-enhance-mode');
        const gradeNote = query('.tbz-grade-note');
        const cuesOverlay = query('.tbz-grade-cues');
        const pictureMode = query('.tbz-picture-mode');
        const canUseGPU = navigator.onLine && !(navigator.deviceMemory && navigator.deviceMemory <= 2) && !navigator.connection?.saveData;
        const Audio = window.AudioContext || window.webkitAudioContext;
        let allowed;
        let audioFailed = false;
        let energyAt = -Infinity;
        const envelope = new Float32Array(128);
        let frameTimer;
        let target = 0;
        let frameVideo;
        let frameHls;
        let frameBlocked = false;
        let audio;
        let chain;
        let shader;
        let generation = 0;
        let dirty = true;
        let videoTime = -1;
        let destroyed = false;
        let selectedMode = 'standard';


        function alive() { return !destroyed && active === session; }

        function armAudio() {
            if (!alive() || video.readyState < 2) return;
            if (allowed === undefined) {
                try {
                    sampleContext.drawImage(video, 0, 0, 8, 8);
                    sampleContext.getImageData(0, 0, 1, 1);
                    allowed = true;
                } catch { allowed = false; }
                query('.tbz-acoustic-note').hidden = Boolean(allowed && Audio);
                if (!allowed || !Audio) selectOption(enhanceMode, 'standard');
                const available = allowed && canUseGPU;
                for (const item of pictureMode.children) item.disabled = !available && item.dataset.value !== 'off';
                gradeNote.hidden = available;
                gradeNote.textContent = 'Picture grades are unavailable for this stream or device.';
            }
            if (allowed && Audio && !chain && !audioFailed && navigator.userActivation?.isActive !== false) enhance(selectedMode);
        }

        function removePreview() {
            clearTimeout(frameTimer);
            if (!frameVideo) return;
            const source = frameVideo;
            frameVideo = null;
            frameHls?.destroy();
            frameHls = null;
            source.removeAttribute('src');
            source.load();
            source.remove();
        }

        function seekThumbnail() {
            if (!frameVideo || !Number.isFinite(frameVideo.duration) || preview.hidden) return;
            const time = Math.max(0, Math.min(target, frameVideo.duration - .04));
            if (Math.abs(frameVideo.currentTime - time) < .045 && frameVideo.readyState >= 2) paint(frameVideo);
            else frameVideo.currentTime = time;
        }

        function paint(source) {
            if (!alive() || preview.hidden || source !== frameVideo || source.readyState < 2 ||
                Math.abs(source.currentTime - target) > .23) return;
            try {
                const context = shot.getContext('2d');
                if (!context || !source.videoWidth) return;
                const scale = Math.min(160 / source.videoWidth, 90 / source.videoHeight);
                const width = source.videoWidth * scale;
                const height = source.videoHeight * scale;
                context.fillStyle = '#000';
                context.fillRect(0, 0, 160, 90);
                context.drawImage(source, (160 - width) / 2, (90 - height) / 2, width, height);
                context.getImageData(0, 0, 1, 1);
                shot.hidden = false;
            } catch {
                frameBlocked = true;
                shot.hidden = true;
                removePreview();
            }
        }

        function frame(time) {
            if (!alive() || frameBlocked || !allowed || navigator.connection?.saveData) return;
            target = time;
            shot.hidden = true;
            clearTimeout(frameTimer);
            frameTimer = setTimeout(() => {
                if (!alive() || preview.hidden) return;
                if (frameVideo) return seekThumbnail();

                const source = document.createElement('video');
                frameVideo = source;
                source.className = 'tbz-frame-video';
                source.setAttribute('aria-hidden', 'true');
                source.tabIndex = -1;
                source.muted = true;
                source.playsInline = true;
                source.preload = 'metadata';
                if (video.crossOrigin) source.crossOrigin = video.crossOrigin;
                source.addEventListener('loadedmetadata', seekThumbnail);
                source.addEventListener('loadeddata', () => paint(source));
                source.addEventListener('seeked', () => paint(source));
                source.addEventListener('error', () => {
                    if (frameVideo !== source) return;
                    frameBlocked = true;
                    removePreview();
                }, { once: true });
                query('.tbz-player-wrap').append(source);
                if (Hls && /\.m3u8$/i.test(new URL(stream).pathname)) {
                    frameHls = new Hls({ startPosition: target, startLevel: 0, maxBufferLength: 4, maxMaxBufferLength: 8, backBufferLength: 0 });
                    frameHls.autoLevelCapping = 0;
                    frameHls.on(Hls.Events.ERROR, (_event, info) => {
                        if (!info.fatal) return;
                        frameBlocked = true;
                        removePreview();
                    });
                    frameHls.attachMedia(source);
                    frameHls.loadSource(stream);
                } else source.src = stream;
            }, 120);
        }

        function quietShader() {
            generation++;
            cuesOverlay.hidden = true;
            if (!shader) return;
            shader.canvas.remove();
            shader.destroy();
            shader = null;
        }

        async function picture(mode, webGLOnly = false) {
            if (!alive() || !allowed || !canUseGPU) return;
            if (mode === 'off') { gradeNote.hidden = true; return quietShader(); }
            gradeNote.hidden = mode !== 'hdr';
            if (mode === 'hdr') gradeNote.textContent = 'Tone-mapped preview on the browser’s standard-range canvas.';
            if (shader) {
                dirty = true;
                return;
            }
            const tag = ++generation;
            const fallback = () => {
                if (!alive() || tag !== generation) return;
                const retryWithWebGL = shader?.name === 'WebGPU' && !webGLOnly;
                quietShader();
                if (retryWithWebGL) {
                    picture(pictureMode.dataset.value, true);
                    return;
                }
                selectOption(pictureMode, 'off');
                notice('Original picture used on this device');
            };
            try {
                await loadScript(config.gpuUrl, () => typeof window.tbzCinemaGPU === 'function');
                if (!alive() || tag !== generation) return;
                const candidate = await window.tbzCinemaGPU(fallback, webGLOnly);
                if (!alive() || tag !== generation) {
                    candidate?.destroy();
                    return;
                }
                if (!candidate) return fallback();
                shader = candidate;
                dirty = true;
                query('.tbz-media').append(shader.canvas);
            } catch { fallback(); }
        }

        function render() {
            if (!shader || !alive() || document.hidden || video.readyState < 2) return;
            const cues = [...video.textTracks].filter(track => track.mode === 'showing')
                .flatMap(track => [...(track.activeCues || [])]).map(cue => cue.getCueAsHTML?.().textContent || cue.text || '').join('\n');
            if (cuesOverlay.textContent !== cues) cuesOverlay.textContent = cues;
            cuesOverlay.hidden = !cues || shader.canvas.hidden;
            if (!dirty && videoTime === video.currentTime) return;
            try {
                const mode = ['laser', 'hdr', 'anaglyph', 'sbs'].indexOf(pictureMode.dataset.value) + 1;
                shader.draw(video, mode);
                shader.canvas.hidden = false;
                dirty = false;
                videoTime = video.currentTime;
            } catch {
                const mode = pictureMode.dataset.value;
                const retryWithWebGL = shader.name === 'WebGPU';
                quietShader();
                if (retryWithWebGL) {
                    picture(pictureMode.dataset.value, true);
                    return;
                }
                selectOption(pictureMode, 'off');
                notice('Original picture used on this device');
            }
        }

        function audioGraph(context) {
            const levels = Object.fromEntries(acousticModes.map(([mode]) => {
                const gain = context.createGain();
                gain.gain.value = mode === 'standard' ? 1 : 0;
                gain.connect(context.destination);
                return [mode, gain];
            }));
            function filter(type, frequency, gain = 0) {
                const node = context.createBiquadFilter();
                node.type = type;
                node.frequency.value = frequency;
                node.gain.value = gain;
                node.Q.value = .85;
                return node;
            }
            function compressor(threshold, ratio, knee) {
                const node = context.createDynamicsCompressor();
                node.threshold.value = threshold;
                node.ratio.value = ratio;
                node.knee.value = knee;
                node.attack.value = .008;
                node.release.value = .18;
                return node;
            }
            const stereo = context.createGain();
            stereo.channelCount = 2;
            stereo.channelCountMode = 'explicit';
            stereo.channelInterpretation = 'speakers';
            const splitter = context.createChannelSplitter(2);
            stereo.connect(splitter);

            const mid = context.createGain();
            const side = context.createGain();
            for (let i = 0; i < 2; i++) {
                const center = context.createGain();
                const difference = context.createGain();
                center.gain.value = .5;
                difference.gain.value = i ? -.5 : .5;
                splitter.connect(center, i).connect(mid);
                splitter.connect(difference, i).connect(side);
            }
            const presence = filter('peaking', 2600, 4);
            const dialogue = compressor(-18, 2.3, 16);
            mid.connect(filter('highpass', 105)).connect(presence).connect(dialogue);
            const voice = context.createChannelMerger(2);
            const duck = context.createGain();
            side.connect(duck);
            for (let i = 0; i < 2; i++) {
                const image = context.createGain();
                image.gain.value = i ? -1 : 1;
                dialogue.connect(voice, 0, i);
                duck.connect(image).connect(voice, 0, i);
            }
            voice.connect(levels.voice);
            const speechMeter = context.createAnalyser();
            speechMeter.fftSize = 256;
            mid.connect(filter('bandpass', 1900)).connect(speechMeter);

            const spatial = context.createGain();
            spatial.gain.value = .76;
            for (let i = 0; i < 2; i++) {
                const ear = context.createPanner();
                ear.panningModel = 'HRTF';
                ear.rolloffFactor = 0;
                ear.positionX.value = i ? .72 : -.72;
                ear.positionZ.value = -1;
                splitter.connect(ear, i).connect(spatial);
            }
            const convolver = context.createConvolver();
            convolver.normalize = false;
            const impulse = context.createBuffer(2, Math.ceil(.095 * context.sampleRate), context.sampleRate);
            for (let i = 0; i < 2; i++) {
                const ear = impulse.getChannelData(i);
                for (const [delay, gain] of [[.011, .14], [.022, -.095], [.034, .075], [.051, -.045], [.072, .026]]) {
                    ear[Math.round((delay + i * .003) * context.sampleRate)] = gain;
                }
            }
            convolver.buffer = impulse;
            const limiter = compressor(-7, 3, 12);
            spatial.connect(limiter);
            spatial.connect(convolver).connect(limiter);
            limiter.connect(levels.spatial);

            const bass = filter('lowshelf', 75, 5);
            bass.connect(compressor(-11, 2.2, 12)).connect(levels.bass);
            const meter = context.createAnalyser();
            meter.fftSize = 256;
            const source = context.createMediaElementSource(video);
            source.connect(levels.standard);
            source.connect(stereo);
            source.connect(bass);
            source.connect(meter);
            meter.smoothingTimeConstant = .78;
            // At a 256-point FFT, a separate band-pass meter resolves bass below the first FFT bin.
            const bassMeter = context.createAnalyser();
            bassMeter.fftSize = 256;
            source.connect(filter('highpass', 20)).connect(filter('lowpass', 120)).connect(bassMeter);
            return { source, levels, meter, speechMeter, duck, bassMeter,
                samples: new Uint8Array(256), speech: new Uint8Array(256), bass: new Uint8Array(256), spectrum: new Uint8Array(128) };
        }

        async function enhance(mode) {
            if (!alive() || !allowed || !Audio || audioFailed) return;
            selectedMode = mode;
            try {
                audio ||= new Audio();
                if (audio.state !== 'running') await audio.resume();
                if (!alive()) return;
                chain ||= audioGraph(audio);
                const now = audio.currentTime;
                for (const [name, node] of Object.entries(chain.levels)) {
                    const gain = node.gain;
                    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
                    else { const current = gain.value; gain.cancelScheduledValues(now); gain.setValueAtTime(current, now); }
                    gain.setTargetAtTime(name === selectedMode ? 1 : 0, now, .012);
                }
                query('.tbz-energy').hidden = false;
            } catch {
                if (!alive()) return;
                if (chain) {
                    chain.source.disconnect();
                    chain.source.connect(audio.destination);
                    chain = null;
                }
                audioFailed = true;
                selectOption(enhanceMode, 'standard');
                selectedMode = 'standard';
                query('.tbz-acoustic-note').textContent = 'Acoustic processing is unavailable for this stream.';
                query('.tbz-acoustic-note').hidden = false;
                notice('Audio enhancement unavailable for this source');
            }
        }

        function rms(analyser, samples) {
            analyser.getByteTimeDomainData(samples);
            return Math.sqrt(samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length);
        }

        function energy(now) {
            if (!chain || !session.playing || !session.duration || now - energyAt < 1000 / 60) return;
            energyAt = now;
            if (selectedMode === 'voice') {
                const speech = rms(chain.speechMeter, chain.speech);
                chain.duck.gain.setTargetAtTime(.82 - Math.min(.54, speech * 4), audio.currentTime, .055);
            }
            const canvas = query('.tbz-energy');
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            const level = rms(chain.meter, chain.samples);
            const fraction = Math.max(0, Math.min(1, video.currentTime / session.duration));
            const bin = Math.min(envelope.length - 1, Math.floor(fraction * envelope.length));
            envelope[bin] = Math.max(envelope[bin], Math.min(1, level * 3.2));
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#fff2b5';
            for (let i = 0; i <= bin; i++) {
                const height = Math.max(1, envelope[i] * canvas.height);
                ctx.fillRect(i * 3 + 1, (canvas.height - height) / 2, 1.6, height);
            }
        }

        function musicBands() {
            if (!chain || audio.state !== 'running') return null;
            chain.meter.getByteFrequencyData(chain.spectrum);
            const binHz = audio.sampleRate / 256;
            function magnitude(low, high, peak = false) {
                const first = Math.max(1, Math.ceil(low / binHz));
                const end = Math.min(chain.spectrum.length, Math.ceil(high / binHz));
                let sum = 0;
                for (let i = first; i < end; i++) {
                    const normalized = chain.spectrum[i] / 255;
                    sum = peak ? Math.max(sum, normalized) : sum + normalized ** 2;
                }
                return peak ? sum : Math.sqrt(sum / Math.max(1, end - first));
            }
            return [Math.min(1, rms(chain.bassMeter, chain.bass) * 4),
                magnitude(120, 2500), magnitude(2500, 16000, true)];
        }

        return {
            armAudio, energy, musicBands, preview: frame, enhance: mode => { armAudio(); if (!allowed || !Audio || audioFailed) { selectOption(enhanceMode, 'standard'); return; } enhance(mode); }, picture, render,
            shaderMode: () => shader ? shader.name + ' · ' + grades.find(([id]) => id === pictureMode.dataset.value)?.[1] : 'Off · raw video',
            audioMode: () => acousticModes.find(([mode]) => mode === selectedMode)?.[2],
            destroy() {
                destroyed = true;
                quietShader();
                removePreview();
                audio?.close().catch(() => {});
            },
        };
    }

    function startNative(session, stream, resume, Hls) {
        if (active !== session) return;
        dialog.classList.remove('tbz-source-pending');
        const earlyVideo = session.earlyVideo;
        const reuse = earlyVideo?.src === stream;
        if (earlyVideo && !reuse) {
            earlyVideo.pause();
            earlyVideo.removeAttribute('src');
            earlyVideo.load();
        }
        session.earlyVideo = null;
        const video = reuse ? earlyVideo : document.createElement('video');
        const captionTrack = () => Array.from(video.textTracks).find(track => ['subtitles', 'captions'].includes(track.kind));
        let videoFrame;
        let previousPresentation;
        let fps;
        const trackFrame = (_now, info) => {
            if (previousPresentation) {
                const delta = (info.mediaTime - previousPresentation.mediaTime) /
                    Math.max(1, info.presentedFrames - previousPresentation.presentedFrames);
                if (delta >= 1 / 144 && delta <= .2) fps = fps ? fps * .88 + .12 / delta : 1 / delta;
            }
            previousPresentation = info;
            videoFrame = video.requestVideoFrameCallback(trackFrame);
        };
        const adaptive = /\.m3u8$/i.test(new URL(stream).pathname);
        const hls = Hls && adaptive ? new Hls({ capLevelToPlayerSize: false }) : null;
        if (adaptive && !hls && !video.canPlayType('application/vnd.apple.mpegurl')) {
            if (session.data.youtube || session.data.vimeo) startFallbackTrailer(session);
            else unavailable(session);
            return;
        }
        if (video.requestVideoFrameCallback) videoFrame = video.requestVideoFrameCallback(trackFrame);
        video.playsInline = true;
        video.preload = 'auto';
        video.muted = false;
        video.volume = 1;
        if (session.data.subtitles) {
            video.crossOrigin = 'anonymous';
            const track = document.createElement('track');
            track.kind = 'subtitles';
            track.label = 'Subtitles';
            track.src = session.data.subtitles;
            video.append(track);
        }
        let startAt = resume;
        let requestedQuality = -1;
        let disposed = false;
        let manifestFailed = false;
        let decodedBytes;
        let decodedAt;
        let decodedPosition;
        let measuredBitrate;
        let playAttempt = 0;
        const play = (allowMutedFallback = false) => {
            const attempt = ++playAttempt;
            video.play()?.catch(error => {
                if (disposed || active !== session || attempt !== playAttempt || error.name !== 'NotAllowedError') return;
                session.audioPrompt = true;
                update(session);
                if (allowMutedFallback && !video.muted) {
                    video.muted = true;
                    play();
                }
            });
        };
        const kind = adaptive ? (hls ? 'HLS · adaptive' : 'HLS · native') : 'Direct video';
        const reload = at => {
            if (disposed) return;
            startAt = at;
            watchBuffer(session, 'waiting', reload);
            if (hls) {
                if (video.error) hls.recoverMediaError();
                else if (manifestFailed || !hls.levels.length) {
                    manifestFailed = false;
                    hls.loadSource(stream);
                } else {
                    hls.stopLoad();
                    hls.startLoad(at);
                }
                play();
            } else {
                video.load();
                play();
            }
        };
        const stopWaiting = () => {
            if (disposed || active !== session) return;
            watchBuffer(session, 'ready', reload);
            status('');
            if (query('.tbz-notice').textContent === 'Reconnecting…') notice('');
        };
        video.addEventListener('loadedmetadata', () => {
            if (disposed || active !== session) return;
            syncPlayerViewport();
            if (startAt > 10 && startAt < video.duration * .95) {
                video.currentTime = startAt;
            }
        });
        function reportFormat() {
            if (disposed || active !== session || !video.videoWidth) return;
            const level = hls?.levels?.[hls.currentLevel];
            session.hdr = /^(PQ|HLG)$/i.test(level?.videoRange || level?.attrs?.['VIDEO-RANGE'] || '') || frameIsHDR(video);
            const displayHDR = matchMedia('(dynamic-range: high)').matches;
            const label = resolution(video.videoWidth, video.videoHeight);
            const badge = query('.tbz-format');
            const high = level?.bitrate >= 16000000;
            badge.textContent = [label, session.hdr ? (displayHDR ? 'HDR' : 'HDR source') : '', high ? 'High bitrate' : ''].filter(Boolean).join(' · ');
            badge.hidden = !badge.textContent;
            syncPlayerViewport();
            if (!hls && label) {
                tabOptions('.tbz-quality', [[0, label + (session.hdr ? ' · HDR' : '') + ' (source)']], 0, true);
            }
        }
        for (const event of ['loadeddata','resize']) video.addEventListener(event, reportFormat);
        const waiting = () => { if (!disposed && active === session) watchBuffer(session, video.paused ? 'ready' : 'waiting', reload); };
        video.addEventListener('waiting', waiting);
        video.addEventListener('stalled', waiting);
        video.addEventListener('playing', () => {
            if (active === session && !disposed) {
                dialog.classList.add('tbz-has-frame');
                update(session);
            }
        });
        video.addEventListener('ended', () => trailerEnded(session));
        for (const event of ['playing','canplay','pause','ended','seeked']) video.addEventListener(event, stopWaiting);
        video.addEventListener('error', () => { if (!disposed && !hls) retry(session, reload); });
        session.engine = {
            kind, play, pause: () => video.pause(), seek: time => {
                video.currentTime = time;
                session.progress = time;
            },
            mute: () => { video.muted = !video.muted; },
            unmute: () => {
                video.muted = false;
                video.volume = 1;
                session.audioPrompt = false;
                play();
            },
            volume: amount => { video.volume = amount; video.muted = !amount; session.audioPrompt = false; },
            rate: amount => { video.playbackRate = amount; },
            hasCaptions: () => Boolean(captionTrack() || hls?.subtitleTracks?.length),
            captions: () => {
                if (!session.data.subtitles && hls?.subtitleTracks?.length) {
                    hls.subtitleTrack = hls.subtitleTrack >= 0 ? -1 : 0;
                    displayCaptions(session, hls.subtitleTrack >= 0);
                    return;
                }
                const track = captionTrack();
                if (track) {
                    track.mode = track.mode === 'showing' ? 'hidden' : 'showing';
                    displayCaptions(session, track.mode === 'showing');
                }
            },
            audio: index => {
                if (hls) hls.audioTrack = index;
                else if (video.audioTracks) Array.from(video.audioTracks).forEach((track, i) => { track.enabled = i === index; });
            },
            pip: document.pictureInPictureEnabled && video.requestPictureInPicture ? () => {
                const promise = document.pictureInPictureElement ? document.exitPictureInPicture() : video.requestPictureInPicture();
                promise.catch(() => notice('Picture-in-Picture unavailable'));
            } : video.webkitSetPresentationMode && video.webkitSupportsPresentationMode?.('picture-in-picture') ? () => {
                try {
                    video.webkitSetPresentationMode(video.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
                } catch { notice('Picture-in-Picture unavailable'); }
            } : null,
            airplay: video.webkitShowPlaybackTargetPicker ? () => {
                try { video.webkitShowPlaybackTargetPicker(); } catch { notice('AirPlay unavailable'); }
            } : null,
            quality: hls ? level => {
                requestedQuality = level;
                hls.autoLevelCapping = -1;
                hls.capLevelToPlayerSize = false;
                hls.nextLevel = level;
            } : null,
            clock: () => video.currentTime,
            frameDuration: () => fps ? 1 / fps : 0,
            setLoop: enabled => { video.loop = enabled; },
            read: () => ({
                time: video.currentTime, duration: video.duration, playing: !video.paused && !video.ended,
                paused: video.paused && !video.ended,
                muted: video.muted, volume: video.volume, buffered: video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0,
            }),
            stats: () => {
                const data = video.getVideoPlaybackQuality?.();
                const buffered = [...Array(video.buffered.length).keys()].find(i => video.buffered.start(i) <= video.currentTime && video.buffered.end(i) >= video.currentTime);
                const now = performance.now();
                const bytes = video.webkitVideoDecodedByteCount;
                if (Number.isFinite(bytes) && (decodedAt === undefined || now - decodedAt >= 900)) {
                    const elapsed = video.currentTime - decodedPosition;
                    if (elapsed > .2 && elapsed < 4 && bytes > decodedBytes) measuredBitrate = (bytes - decodedBytes) * 8 / elapsed;
                    decodedAt = now;
                    decodedBytes = bytes;
                    decodedPosition = video.currentTime;
                }
                const rate = hls?.levels?.[hls.currentLevel]?.bitrate || measuredBitrate;
                return {
                    'Engine mode': kind, Resolution: video.videoWidth ? video.videoWidth + ' × ' + video.videoHeight : '',
                    FPS: fps ? fps.toFixed(1) : '',
                    'Dynamic range': session.hdr ? 'HDR source' : '',
                    Bitrate: rate ? (rate / 1000000).toFixed(2) + ' Mbps' : 'Not reported',
                    'Buffer health': buffered === undefined ? '0 s' : (video.buffered.end(buffered) - video.currentTime).toFixed(1) + ' s',
                    'Dropped frames': data?.droppedVideoFrames, Speed: video.playbackRate + '×',
                    Quality: hls ? (requestedQuality === -1 ? 'Auto' : (hls.levels[requestedQuality]?.height || '') + 'p') : '',
                };
            },
            destroy: () => {
                disposed = true;
                if (videoFrame !== undefined) video.cancelVideoFrameCallback?.(videoFrame);
                hls?.destroy();
                video.pause();
                video.removeAttribute('src');
                video.load();
            },
        };
        query('.tbz-media').replaceChildren(video);
        video.addEventListener('ratechange', () => {
            if (!disposed) displayRate(session, video.playbackRate);
        }, { signal: session.abort.signal });
        const cinema = enhanceNative(session, video, stream, Hls);
        session.engine.cinema = cinema;
        session.engine.setLoop(query('.tbz-loop-input').checked);
        video.addEventListener('loadeddata', cinema.armAudio);
        cinema.armAudio();
        const disposeMedia = session.engine.destroy;
        session.engine.destroy = () => { cinema.destroy(); disposeMedia(); };
        playbackControls(session);
        const audioTracks = () => {
            if (active !== session) return;
            const tracks = Array.from(hls?.audioTracks || video.audioTracks || []);
            tabOptions('.tbz-audio', tracks.length > 1 ? tracks.map((track, index) => [
                index, track.name || track.label || track.lang || track.language || 'Track ' + (index + 1),
            ]) : []);
            const index = hls ? hls.audioTrack : tracks.findIndex(track => track.enabled);
            if (index >= 0) selectOption(query('.tbz-audio'), index);
        };
        video.addEventListener('loadedmetadata', audioTracks);
        if (hls) {
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                if (active !== session) return;
                const levels = hls.levels.map((level, index) => {
                    const label = resolution(level.width, level.height) || Math.round(level.bitrate / 1000) + ' kbps';
                    const hdr = /^(PQ|HLG)$/i.test(level.videoRange || level.attrs?.['VIDEO-RANGE'] || '');
                    return [index, label + (hdr ? ' · HDR' : '')];
                });
                playbackControls(session, [[-1, 'Auto'], ...levels.reverse()], speeds, requestedQuality);
                audioTracks();
            });
            hls.on(Hls.Events.LEVEL_SWITCHED, reportFormat);
            hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, audioTracks);
            hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
                if (active === session && session.engine.hasCaptions()) query('.tbz-settings [data-action="cc"]').hidden = false;
            });
            hls.on(Hls.Events.ERROR, (_event, data) => {
                if (disposed || !data.fatal) return;
                manifestFailed = data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR ||
                    data.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT;
                if (video.canPlayType('application/vnd.apple.mpegurl') && (manifestFailed || session.attempts >= 2)) {
                    const time = video.currentTime || startAt;
                    teardown(session);
                    session.attempts = 0;
                    startNative(session, stream, time);
                    return;
                }
                retry(session, reload);
            });
            hls.attachMedia(video);
            hls.loadSource(stream);
        } else if (!reuse) video.src = stream;
        if (video.readyState >= 2) {
            reportFormat();
            if (startAt > 10 && startAt < video.duration * .95) video.currentTime = startAt;
            if (!video.paused) dialog.classList.add('tbz-has-frame');
        }
        if (video.paused || video.readyState < 3) watchBuffer(session, 'waiting', reload);
        play(true);
        startTicker(session);
    }

    function startFallbackTrailer(session) {
        session.attempts = 0;
        session.sync = false;
        session.key = session.data.vimeo ? 'tbz-resume:vimeo:' + session.data.vimeo : 'tbz-resume:youtube:' + session.data.youtube;
        session.time = session.duration = session.progress = 0;
        session.saved = undefined;
        session.started = false;
        const seconds = value(readResume(session.key)?.seconds);
        startTrailer(session, seconds > 10 ? seconds : 0);
    }

    function startTrailer(session, at) {
        if (session.data.vimeo) startVimeo(session, at);
        else startYouTube(session, at);
    }

    async function startVimeo(session, at) {
        if (active !== session) return;
        const id = session.data.vimeo;
        dialog.classList.remove('tbz-source-pending');
        dialog.classList.add('tbz-youtube', 'tbz-youtube-scrim');
        const iframe = document.createElement('iframe');
        iframe.title = session.data.title;
        iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
        iframe.allowFullscreen = true;
        iframe.src = 'https://player.vimeo.com/video/' + id +
            '?autoplay=1&controls=0&playsinline=1&dnt=1#t=' + Math.floor(at) + 's';
        query('.tbz-media').replaceChildren(iframe);
        syncPlayerViewport();
        const source = query('.tbz-official');
        source.href = 'https://vimeo.com/' + id;
        source.textContent = 'Watch on Vimeo ↗';
        source.hidden = false;
        const offline = () => { if (active === session) unavailable(session, true); };
        try {
            await loadScript('https://player.vimeo.com/api/player.js', () => typeof window.Vimeo?.Player === 'function');
            if (active !== session) return;
            const player = new window.Vimeo.Player(iframe);
            const state = { time: at, duration: 0, volume: 1, muted: false, playing: false, paused: false, buffered: 0 };
            const use = (fn, failed = () => {}) => Promise.resolve().then(fn).catch(failed);
            const playback = () => use(() => player.play().then(() => report(true)), () => {
                if (active !== session) return;
                session.audioPrompt = true;
                notice('Tap Play to start the trailer');
                update(session);
            });
            const reload = () => offline();
            let captions;
            let readyTimer = setTimeout(offline, 7000);
            session.engine = {
                kind: 'vimeo',
                play: playback,
                pause: () => use(() => player.pause()),
                seek: seconds => use(() => player.setCurrentTime(seconds)),
                mute: () => use(async () => { await player.setMuted(true); state.muted = true; }),
                unmute: () => use(async () => {
                    await player.setMuted(false);
                    if (!state.volume) await player.setVolume(1);
                    state.muted = false;
                    session.audioPrompt = false;
                    if (!state.playing) playback();
                }),
                volume: amount => use(async () => {
                    await player.setVolume(amount);
                    await player.setMuted(!amount);
                    state.volume = amount;
                    state.muted = !amount;
                }),
                rate: speed => use(async () => {
                    const rate = await player.setPlaybackRate(speed);
                    displayRate(session, rate);
                }, () => notice('Speed unavailable for this trailer')),
                captions: () => use(async () => {
                    if (captions) await player.disableTextTrack();
                    else {
                        const [track] = await player.getTextTracks();
                        if (!track) return;
                        await player.enableTextTrack(track.language, track.kind);
                    }
                    captions = !captions;
                    displayCaptions(session, captions);
                }),
                read: () => state,
                stats: () => ({ 'Engine mode': 'Vimeo embed' }),
                destroy: () => {
                    clearTimeout(readyTimer);
                    use(() => player.destroy());
                },
            };
            function report(playing, paused = false) {
                if (active !== session) return;
                state.playing = playing;
                state.paused = paused;
                dialog.classList.toggle('tbz-youtube-scrim', !playing);
                if (playing) {
                    dialog.classList.add('tbz-has-frame');
                    notice('');
                }
                update(session);
            }
            player.on('playing', () => report(true));
            player.on('pause', () => report(false, true));
            player.on('ended', () => { report(false); trailerEnded(session); });
            player.on('bufferstart', () => watchBuffer(session, 'waiting', reload));
            player.on('bufferend', () => watchBuffer(session, 'ready', reload));
            player.on('timeupdate', event => { state.time = event.seconds; state.duration = event.duration; });
            player.on('progress', event => { state.buffered = event.seconds; });
            player.on('volumechange', event => { state.volume = event.volume; });
            player.on('error', error => {
                if (['PrivacyError', 'PasswordError'].includes(error?.name)) offline();
            });
            await player.ready();
            if (active !== session) return;
            clearTimeout(readyTimer);
            state.duration = await player.getDuration();
            if (active !== session) return;
            playbackControls(session);
            if (at > 10 && at < state.duration * .95) use(() => player.setCurrentTime(at));
            playback();
            startTicker(session);
        } catch { offline(); }
    }

    function startYouTube(session, at) {
        if (active !== session) return;
        const id = session.data.youtube;
        dialog.classList.remove('tbz-source-pending');
        dialog.classList.add('tbz-youtube', 'tbz-youtube-settings', 'tbz-youtube-scrim');
        const lens = query('.tbz-lens-mode').dataset.value;
        const youtubeLenses = lenses.filter(([id]) => id !== 'epiq');
        const selectedLens = youtubeLenses.some(([id]) => id === lens) ? lens : 'original';
        tabOptions('.tbz-lens-mode', youtubeLenses, selectedLens);
        const iframe = document.createElement('iframe');
        iframe.className = 'tbz-youtube-frame';
        iframe.title = session.data.title;
        iframe.tabIndex = -1;
        iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        iframe.allowFullscreen = true;
        iframe.referrerPolicy = 'strict-origin-when-cross-origin';
        const url = new URL('https://www.youtube-nocookie.com/embed/' + id);
        url.search = new URLSearchParams({
            autoplay: '1', enablejsapi: '1', playsinline: '1', rel: '0', controls: '0', fs: '0', disablekb: '1',
            origin: location.origin, start: String(Math.floor(at)),
        });
        if (session.audioPreference?.muted) url.searchParams.set('mute', '1');
        iframe.src = url.href;
        query('.tbz-media').replaceChildren(iframe);
        syncPlayerViewport();
        const source = query('.tbz-official');
        source.href = 'https://www.youtube.com/watch?v=' + id;
        source.textContent = isIOSWebKit ? 'Open YouTube for native fullscreen ↗' : 'Open in YouTube ↗';
        source.hidden = false;
        status('');

        const showYouTubeRecovery = () => {
            if (active !== session || !iframe.isConnected) return;
            unavailable(session, true);
        };
        const connect = () => {
            if (active !== session || !iframe.isConnected) return;
            let player;
            let ready = false;
            let playing = false;
            let paused = false;
            let captions = false;
            let resumeChecked = !at;
            let triedMuted = false;
            let checkedPlayingAudio = false;
            let readyTimer;
            const safe = (fn, fallback) => {
                try {
                    if (ready) return fn();
                } catch {}
                return fallback;
            };
            const unmute = () => {
                player.setVolume(100);
                player.unMute();
            };
            const reopen = time => {
                teardown(session);
                startYouTube(session, time);
            };
            session.engine = {
                kind: 'youtube',
                play: () => safe(() => player.playVideo()),
                pause: () => safe(() => player.pauseVideo()),
                seek: time => { safe(() => player.seekTo(time, true)); session.progress = time; },
                mute: () => safe(() => {
                    const muted = !player.isMuted() && player.getVolume() > 0;
                    if (muted) player.mute();
                    else unmute();
                    session.audioPreference = { muted, volume: player.getVolume() };
                }),
                unmute: () => safe(() => {
                    session.audioPrompt = false;
                    session.audioPreference = { muted: false, volume: 100 };
                    unmute();
                    if (!playing) player.playVideo();
                }),
                volume: amount => safe(() => {
                    session.audioPrompt = false;
                    session.audioPreference = { muted: !amount, volume: amount * 100 };
                    player.setVolume(amount * 100);
                    if (amount) player.unMute();
                    else player.mute();
                }),
                rate: amount => safe(() => player.setPlaybackRate(amount)),
                captions: () => safe(() => {
                    if (captions) player.unloadModule('captions');
                    else player.loadModule('captions');
                    captions = !captions;
                    displayCaptions(session, captions);
                }),
                read: () => safe(() => {
                    const duration = player.getDuration();
                    if (!resumeChecked && duration > 0) {
                        resumeChecked = true;
                        if (at >= duration * .95) {
                            player.seekTo(0, true);
                            notice('');
                        }
                    }
                    return {
                        time: player.getCurrentTime(), duration, playing, paused,
                        muted: player.isMuted(), volume: player.getVolume() / 100,
                        buffered: player.getVideoLoadedFraction() * duration,
                    };
                }, { time: at, volume: 1 }),
                stats: () => ({
                    'Engine mode': 'YouTube embed', Quality: safe(() => player.getPlaybackQuality(), ''),
                    'Buffer health': safe(() => Math.max(0, player.getVideoLoadedFraction() * player.getDuration() - player.getCurrentTime()).toFixed(1) + ' s', ''),
                    Speed: safe(() => player.getPlaybackRate() + '×', ''),
                    Bitrate: 'Not reported by YouTube',
                }),
                destroy: () => {
                    clearTimeout(readyTimer);
                    try { player?.destroy(); } catch {}
                },
            };
            player = new window.YT.Player(iframe, { events: {
                onReady: () => {
                    if (active !== session || !iframe.isConnected) return;
                    ready = true;
                    clearTimeout(readyTimer);
                    safe(() => {
                        if (session.audioPreference?.muted) player.mute();
                        else if (session.audioPreference) {
                            player.setVolume(session.audioPreference.volume);
                            player.unMute();
                        } else unmute();
                    });
                    const rates = safe(() => player.getAvailablePlaybackRates(), []);
                    playbackControls(session, [], speeds.filter(rate => rates.includes(rate)));
                },
                onAutoplayBlocked: () => {
                    if (active !== session || !iframe.isConnected) return;
                    session.audioPrompt = true;
                    if (!triedMuted && !session.audioPreference) {
                        triedMuted = true;
                        safe(() => { player.mute(); player.playVideo(); });
                    }
                },
                onPlaybackRateChange: ({ data }) => {
                    if (iframe.isConnected) displayRate(session, data);
                },
                onStateChange: ({ data }) => {
                    if (active !== session || !iframe.isConnected) return;
                    const resumed = data === window.YT.PlayerState.PLAYING;
                    const buffering = data === window.YT.PlayerState.BUFFERING;
                    if (!buffering) {
                        playing = resumed;
                        paused = data === window.YT.PlayerState.PAUSED;
                    }
                    dialog.classList.toggle('tbz-youtube-scrim', !playing);
                    watchBuffer(session, buffering ? 'waiting' : 'ready', reopen);
                    if (resumed) {
                        dialog.classList.add('tbz-has-frame');
                        status('');
                        notice('');
                        if (!checkedPlayingAudio && !session.audioPreference && !triedMuted) safe(unmute);
                        checkedPlayingAudio = true;
                        if (safe(() => !player.isMuted() && player.getVolume() > 0, false)) session.audioPrompt = false;
                    }
                    update(session);
                    if (data === window.YT.PlayerState.ENDED) trailerEnded(session);
                },
                onError: ({ data }) => {
                    if (active !== session || !iframe.isConnected) return;
                    if ([2, 100, 101, 150, 153].includes(data)) {
                        teardown(session);
                        dialog.classList.add('tbz-empty');
                        dialog.classList.remove('tbz-playing');
                        status('This video is unavailable in the embedded player.', id);
                        reveal();
                    } else retry(session, reopen);
                },
            } });
            if (!ready) readyTimer = setTimeout(showYouTubeRecovery, 6000);
            startTicker(session);
        };
        if (typeof window.YT?.Player === 'function') {
            try { connect(); } catch { showYouTubeRecovery(); }
        } else loadScript('https://www.youtube.com/iframe_api', () => typeof window.YT?.Player === 'function')
            .then(connect).catch(showYouTubeRecovery);
    }

    async function open(trigger, id, slug, fallback, posterURL, earlyVideo) {
        if (!dialog) create();
        if (active) close();
        const title = trigger.dataset.dhVideoTitle || trigger.dataset.tbzTitle || trigger.getAttribute('aria-label')?.replace(/^Play\s+/i, '') || 'Featured video';
        const session = { trigger, earlyVideo, abort: new AbortController(), data: {}, time: 0, duration: 0, progress: 0, attempts: 0, lastSaved: 0,
            scrollBefore: [window.scrollX, window.scrollY] };
        active = session;
        dialog.classList.remove('tbz-empty','tbz-youtube','hud-hidden','tbz-playing','tbz-youtube-settings');
        query('.tbz-viewport-controls').inert = false;
        dialog.classList.add('tbz-source-pending');
        query('#tbz-cinema-title').textContent = title;
        const poster = query('.tbz-poster');
        poster.hidden = !(posterURL || fallback);
        if (!poster.hidden) poster.src = posterURL || 'https://i.ytimg.com/vi/' + fallback + '/hqdefault.jpg';
        else poster.removeAttribute('src');
        let borderPreference = 'auto';
        try { borderPreference = localStorage.getItem('tbz-player:music-border') || 'auto'; } catch {}
        if (!borders.some(([id]) => id === borderPreference)) borderPreference = 'auto';
        tabOptions('.tbz-music-mode', borders, borderPreference);
        tabOptions('.tbz-lens-mode', lenses, 'original');
        tabOptions('.tbz-picture-mode', grades, 'off', true);
        query('.tbz-grade-note').hidden = false;
        query('.tbz-grade-note').textContent = 'Available on compatible direct streams.';
        for (const property of ['bass','mid','rim','left','right']) query('#tbz-music-border').style.removeProperty('--tbz-music-' + property);
        lockPlayerCanvas(session);
        dialog.showModal();
        syncPlayerViewport();
        updateAura(session);
        query('.tbz-title p').hidden = true;
        query('.tbz-time').textContent = '0:00 / 0:00';
        query('.tbz-seek').value = 0;
        query('.tbz-seek').disabled = true;
        for (const name of ['.tbz-official','[data-action="cc"]','[data-action="pip"]','[data-action="airplay"]','[data-action="skip"]','.tbz-dock [data-action="xray"]','.tbz-settings [data-action="xray"]']) query(name).hidden = true;
        displayCaptions(session, false);
        query('.tbz-xray-content').removeAttribute('data-signature');
        query('.tbz-markers').replaceChildren();
        query('.tbz-played').style.transform = 'scaleX(0)';
        query('.tbz-buffer').style.transform = 'scaleX(0)';
        query('.tbz-format').hidden = true;
        tabOptions('.tbz-speed', []);
        tabOptions('.tbz-quality', []);
        tabOptions('.tbz-chapters', []);
        tabOptions('.tbz-audio', []);
        tabOptions('.tbz-enhance-mode', acousticModes, 'standard');
        for (const [mode, , name] of acousticModes) {
            const item = query('.tbz-enhance-mode [data-value="' + mode + '"]');
            item.title = name;
            item.setAttribute('aria-label', name);
        }
        query('.tbz-acoustic-note').textContent = 'Available for compatible direct streams.';
        query('.tbz-acoustic-note').hidden = false;
        setPanel();
        notice('');
        status('');
        reveal();

        const record = loadMedia(id, slug);
        if (session.earlyVideo) {
            query('.tbz-media').append(session.earlyVideo);
            const showFrame = () => {
                if (active === session && session.earlyVideo) dialog.classList.add('tbz-has-frame');
            };
            if (session.earlyVideo.readyState >= 2 && !session.earlyVideo.paused) showFrame();
            else session.earlyVideo.addEventListener('playing', showFrame, { once: true });
        }
        const requestData = record?.then ? await record : record;
        if (active !== session) return;
        const vimeo = /^[1-9][0-9]{0,11}$/.test(requestData?.vimeo || '') ? requestData.vimeo : '';
        session.data = { ...requestData, vimeo, title: requestData?.title || title,
            youtube: youtubeId(requestData?.youtube) || (vimeo ? '' : fallback) };
        const data = session.data;
        if (poster.hidden && (data.poster || data.youtube)) {
            poster.src = data.poster || 'https://i.ytimg.com/vi/' + data.youtube + '/hqdefault.jpg';
            poster.hidden = false;
        }
        query('#tbz-cinema-title').textContent = data.title;
        const metadata = ['Release year', 'Genre', 'Certification', 'Runtime'].map(key => data.details?.[key]).filter(Boolean);
        query('.tbz-title p').textContent = metadata.join(' · ');
        query('.tbz-title p').hidden = !metadata.length;
        query('.tbz-dock [data-action="xray"]').hidden = false;
        query('.tbz-settings [data-action="xray"]').hidden = false;
        query('.tbz-auto-xray').hidden = false;
        session.sync = Boolean(data.id);
        session.key = data.id ? 'tbz-resume:post:' + data.id : data.vimeo ? 'tbz-resume:vimeo:' + data.vimeo :
            data.youtube ? 'tbz-resume:youtube:' + data.youtube : '';
        let resume = readResume(session.key);
        if (data.id && config.nonce && !session.earlyVideo) {
            const remote = await request('resume/' + data.id, {}, session.abort.signal).catch(() => null);
            if (remote && remote.updated > (resume?.updated || 0)) resume = remote;
        }
        if (active !== session) return;
        const saved = value(resume?.seconds);
        const start = saved > 10 && saved < 86400 ? saved : 0;
        const stream = mediaLink(data.stream || session.earlyVideo?.src, /\.(m3u8|webm|mp4)$/i);
        if (!stream) {
            if (data.youtube || data.vimeo) startTrailer(session, start);
            else unavailable(session);
            return;
        }
        let Hls;
        const probe = document.createElement('video');
        const nativeHls = probe.canPlayType('application/vnd.apple.mpegurl');
        if (/\.m3u8$/i.test(new URL(stream).pathname) && (!nativeHls || window.MediaSource || window.ManagedMediaSource)) {
            await loadScript(config.hlsUrl, () => !!window.Hls).catch(() => {});
            if (window.Hls?.isSupported?.()) Hls = window.Hls;
        }
        if (active === session) startNative(session, stream, start, Hls);
    }

    window.tbzPlayer = {
        warm(trigger) {
            if (!dialog) create();
            const { id, slug } = triggerMedia(trigger);
            loadMedia(id, slug);
        },
        launch(trigger, poster, earlyVideo) {
            const { id, slug, fallback } = triggerMedia(trigger);
            if (!id && !slug && !fallback) return false;
            open(trigger, id, slug, fallback, poster, earlyVideo).catch(() => { if (active?.trigger === trigger) unavailable(active); });
            return true;
        },
    };
    addEventListener('pagehide', () => { if (active) saveResume(active, true); });
})();

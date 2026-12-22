(() => {
    'use strict';

    const resources = new Map();
    function loadScript(url) {
        if (!resources.has(url)) {
            const promise = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = url;
                script.onload = resolve;
                script.onerror = () => {
                    script.remove();
                    resources.delete(url);
                    reject(new Error('A scanner component could not load. Try again.'));
                };
                document.head.append(script);
            });
            resources.set(url, promise);
        }
        return resources.get(url);
    }

    function canvas(width, height) {
        const output = document.createElement('canvas');
        output.width = width;
        output.height = height;
        return output;
    }

    function copy(source) {
        const output = canvas(source.width, source.height);
        output.getContext('2d').drawImage(source, 0, 0);
        return output;
    }

    async function readImage(file) {
        const url = URL.createObjectURL(file);
        try {
            const image = new Image();
            image.src = url;
            await image.decode();
            const scale = Math.min(1, 2800 / Math.max(image.naturalWidth, image.naturalHeight));
            const output = canvas(Math.max(1, Math.round(image.naturalWidth * scale)), Math.max(1, Math.round(image.naturalHeight * scale)));
            const ctx = output.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, output.width, output.height);
            ctx.drawImage(image, 0, 0, output.width, output.height);
            return output;
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    function renderPage(page) {
        const output = copy(page.source);
        if (page.filter === 'original' && !page.brightness) return output;
        const ctx = output.getContext('2d');
        const pixels = ctx.getImageData(0, 0, output.width, output.height);
        const values = pixels.data;
        for (let i = 0; i < values.length; i += 4) {
            const luminance = .2126 * values[i] + .7152 * values[i + 1] + .0722 * values[i + 2];
            const adjustment = page.brightness * 2;
            for (let channel = 0; channel < 3; channel++) {
                const sample = values[i + channel];
                const filtered = page.filter === 'mono' ? (luminance + adjustment > 158 ? 255 : 15)
                    : page.filter === 'gray' ? luminance + adjustment
                    : page.filter === 'clean' ? (sample - 128) * 1.24 + 153 + adjustment
                    : sample + adjustment;
                values[i + channel] = filtered;
            }
        }
        ctx.putImageData(pixels, 0, 0);
        return output;
    }

    function perspective(source, points) {
        const [a, b, c, d] = points.map(({ x, y }) => ({ x: x * (source.width - 1), y: y * (source.height - 1) }));
        const corners = [a, b, c, d];
        if (corners.some((p, i) => {
            const q = corners[(i + 1) % 4];
            const r = corners[(i + 2) % 4];
            return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) <= 0;
        })) throw new Error('Select the four corners in order, starting at the top left.');

        const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
        const width = Math.round(Math.max(distance(a, b), distance(d, c)));
        const height = Math.round(Math.max(distance(a, d), distance(b, c)));
        if (width < 20 || height < 20) throw new Error('Select a larger document area.');
        const dx1 = b.x - c.x, dx2 = d.x - c.x, dx3 = a.x - b.x + c.x - d.x;
        const dy1 = b.y - c.y, dy2 = d.y - c.y, dy3 = a.y - b.y + c.y - d.y;
        const determinant = dx1 * dy2 - dx2 * dy1;
        if (Math.abs(determinant) < 1) throw new Error('Select four distinct corners.');
        const g = (dx3 * dy2 - dx2 * dy3) / determinant;
        const h = (dx1 * dy3 - dx3 * dy1) / determinant;
        const mx = b.x - a.x + g * b.x, nx = d.x - a.x + h * d.x;
        const my = b.y - a.y + g * b.y, ny = d.y - a.y + h * d.y;
        const output = canvas(width, height);
        const ctx = output.getContext('2d');
        const image = ctx.createImageData(width, height);
        const input = source.getContext('2d').getImageData(0, 0, source.width, source.height).data;
        for (let y = 0; y < height; y++) {
            const v = y / (height - 1);
            for (let x = 0; x < width; x++) {
                const u = x / (width - 1);
                const w = g * u + h * v + 1;
                const sx = Math.min(source.width - 1, Math.max(0, Math.round((mx * u + nx * v + a.x) / w)));
                const sy = Math.min(source.height - 1, Math.max(0, Math.round((my * u + ny * v + a.y) / w)));
                const offset = (sy * source.width + sx) * 4;
                const index = (y * width + x) * 4;
                image.data.set(input.subarray(offset, offset + 4), index);
            }
        }
        ctx.putImageData(image, 0, 0);
        return output;
    }

    function colorMarks(source) {
        const size = 180;
        const preview = canvas(size, size);
        const ctx = preview.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, size, size);
        const pixels = ctx.getImageData(0, 0, size, size).data;
        const cells = 30;
        const step = size / cells;
        const dots = new Uint8Array(cells * cells);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const i = (y * size + x) * 4;
                const max = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
                const min = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
                if (max > 75 && max - min > 48) dots[Math.floor(y / step) * cells + Math.floor(x / step)]++;
            }
        }

        const marks = [];
        const visited = new Set();
        for (let index = 0; index < dots.length; index++) {
            if (dots[index] < 3 || visited.has(index)) continue;
            const queue = [index];
            visited.add(index);
            const first = index % cells;
            let minX = first, maxX = first, minY = Math.floor(index / cells), maxY = minY;
            for (const point of queue) {
                const x = point % cells, y = Math.floor(point / cells);
                minX = Math.min(x, minX); maxX = Math.max(x, maxX);
                minY = Math.min(y, minY); maxY = Math.max(y, maxY);
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx, ny = y + dy;
                        if (nx < 0 || ny < 0 || nx >= cells || ny >= cells) continue;
                        const next = ny * cells + nx;
                        if (dots[next] >= 3 && !visited.has(next)) { visited.add(next); queue.push(next); }
                    }
                }
            }
            if (queue.length < 2) continue;
            const width = (maxX - minX + 1) / cells, height = (maxY - minY + 1) / cells;
            if (width * height < .20) marks.push({ x:minX/cells, y:minY/cells, width, height, label:'Possible colored stamp or mark' });
        }
        return marks.slice(0, 12);
    }

    function boxFromPoints(a, b) {
        return { x:Math.min(a.x,b.x), y:Math.min(a.y,b.y), width:Math.abs(a.x-b.x), height:Math.abs(a.y-b.y) };
    }

    function clearBox(source, box) {
        const ctx = source.getContext('2d', { willReadFrequently:true });
        const x = Math.min(source.width - 1, Math.floor(box.x * source.width));
        const y = Math.min(source.height - 1, Math.floor(box.y * source.height));
        const width = Math.max(1, Math.min(source.width - x, Math.ceil(box.width * source.width)));
        const height = Math.max(1, Math.min(source.height - y, Math.ceil(box.height * source.height)));
        const above = y > 0 ? ctx.getImageData(x, y - 1, width, 1).data : null;
        const below = y + height < source.height ? ctx.getImageData(x, y + height, width, 1).data : null;
        const image = ctx.createImageData(width, height);
        for (let yy = 0; yy < height; yy++) {
            const mix = (yy + 1) / (height + 1);
            for (let xx = 0; xx < width; xx++) {
                const target = (yy * width + xx) * 4;
                for (let channel = 0; channel < 3; channel++) {
                    const i = xx * 4 + channel;
                    image.data[target + channel] = (above?.[i] ?? below?.[i] ?? 255) * (1 - mix) + (below?.[i] ?? above?.[i] ?? 255) * mix;
                }
                image.data[target + 3] = 255;
            }
        }
        ctx.putImageData(image, x, y);
    }

    function setup(root) {
        const field = name => root.querySelector('[data-role="' + name + '"]');
        const control = action => root.querySelector('[data-action="' + action + '"]');
        const assets = new URL(root.dataset.assets, location.href);
        const preview = field('document');
        const overlay = field('overlay');
        const pad = field('signature-pad');
        const signaturePad = pad.getContext('2d');
        const pages = [];
        let selected = 0;
        let mode = '';
        let start = null;
        let corners = [];
        let suggestions = [];
        let signature = null;
        let drawing = false;
        let drew = false;
        let busy = false;
        let camera = null;
        let workerRequest = null;
        const current = () => pages[selected];
        const status = message => { field('status').textContent = message; };
        const component = path => loadScript(new URL(path, assets).href);

        async function recognize(source) {
            if (!workerRequest) {
                workerRequest = component('vendor/ocr/tesseract.min.js').then(() => {
                    const base = new URL('vendor/ocr/', assets);
                    return window.Tesseract.createWorker('eng', 1, {
                        workerPath:new URL('worker.min.js', base).href,
                        corePath:new URL('tesseract-core-lstm.wasm.js', base).href,
                        langPath:base.href
                    });
                }).catch(error => { workerRequest = null; throw error; });
            }
            const worker = await workerRequest;
            const { data } = await worker.recognize(source, {}, { blocks:true, text:true });
            const lines = (data.blocks || []).flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines));
            return { text:data.text, lines };
        }

        function marker(box, text, corner = false) {
            const node = document.createElement('span');
            node.className = 'tbzs-marker' + (corner ? ' tbzs-corner' : '');
            node.textContent = text;
            node.style.left = (box.x * 100) + '%';
            node.style.top = (box.y * 100) + '%';
            if (!corner) {
                node.style.width = (box.width * 100) + '%';
                node.style.height = (box.height * 100) + '%';
            }
            overlay.append(node);
        }

        function renderOverlay(dragBox) {
            overlay.replaceChildren();
            suggestions.forEach((item, index) => marker(item, String(index + 1)));
            corners.forEach(point => marker(point, '', true));
            if (dragBox) marker(dragBox, '');
        }

        function renderReview() {
            const list = field('suggestions');
            list.replaceChildren();
            suggestions.forEach((item, i) => {
                const row = document.createElement('li');
                const description = document.createElement('span');
                description.textContent = (i + 1) + '. ' + item.label;
                row.append(description);
                for (const [label, action] of [['Remove', 'approve'], ['Keep', 'keep']]) {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.textContent = label;
                    button.dataset.action = action;
                    button.dataset.index = i;
                    row.append(button);
                }
                list.append(row);
            });
            field('review').hidden = !suggestions.length;
            renderOverlay();
        }

        function setMode(next, message = '') {
            mode = next;
            corners = [];
            start = null;
            field('preview').toggleAttribute('data-editing', Boolean(mode));
            field('guide').hidden = !message;
            field('guide').textContent = message;
            renderOverlay();
        }

        function render(rebuild = true) {
            const page = current();
            field('empty').hidden = Boolean(page);
            field('preview').hidden = !page;
            field('editing').disabled = !page || busy;
            field('page-actions').hidden = !page;
            control('export').disabled = !page || busy;
            control('earlier').disabled = busy || selected === 0;
            control('later').disabled = busy || selected >= pages.length - 1;
            control('delete').disabled = busy;
            control('upload').disabled = busy;
            control('camera').disabled = busy;
            if (page) {
                field('filter').value = page.filter;
                field('brightness').value = page.brightness;
                const output = renderPage(page);
                preview.width = output.width;
                preview.height = output.height;
                preview.getContext('2d').drawImage(output, 0, 0);
            }
            if (rebuild) {
                field('pages').replaceChildren();
                pages.forEach((item, i) => {
                    const row = document.createElement('li');
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.dataset.action = 'page';
                    button.dataset.index = i;
                    button.disabled = busy;
                    button.setAttribute('aria-current', String(selected === i));
                    const img = document.createElement('img');
                    img.alt = '';
                    const small = canvas(100, 80);
                    const ratio = Math.min(small.width/item.source.width,small.height/item.source.height);
                    const w = item.source.width * ratio, h = item.source.height * ratio;
                    small.getContext('2d').drawImage(item.source,(100-w)/2,(80-h)/2,w,h);
                    img.src = small.toDataURL('image/jpeg', .65);
                    button.append(img, 'Page ' + (i + 1));
                    row.append(button);
                    field('pages').append(row);
                });
            }
            renderReview();
        }

        function remember(page) {
            page.history.push({ source:page.source, filter:page.filter, brightness:page.brightness });
            if (page.history.length > 10) page.history.shift();
        }

        function edit(source) {
            const page = current();
            remember(page);
            page.source = source;
            setMode('');
            render();
        }

        function add(source) {
            pages.push({ source, filter:'original', brightness:0, history:[] });
            selected = pages.length - 1;
            suggestions = [];
            setMode('');
        }

        function point(event, target) {
            const rect = target.getBoundingClientRect();
            const clamp = v => Math.max(0, Math.min(1, v));
            return { x:clamp((event.clientX-rect.x)/rect.width), y:clamp((event.clientY-rect.y)/rect.height) };
        }

        async function detect() {
            setMode('');
            const source = renderPage(current());
            suggestions = colorMarks(source);
            renderReview();
            status('Checking for possible added text and stamps…');
            try {
                const { lines } = await recognize(source);
                for (const { bbox, text } of lines) {
                    if (!text.trim() || suggestions.length >= 18) break;
                    const x = bbox.x0/source.width, y = bbox.y0/source.height;
                    const width = (bbox.x1-bbox.x0)/source.width, height = (bbox.y1-bbox.y0)/source.height;
                    if (!(x < .045 || y < .09 || y + height > .91 || x + width > .955) || width * height > .09) continue;
                    if (suggestions.some(box => x < box.x + box.width && x + width > box.x && y < box.y + box.height && y + height > box.y)) continue;
                    suggestions.push({ x, y, width, height, label:'Possible margin text · ' + text.trim().slice(0, 40) });
                }
                status(suggestions.length ? 'Review each suggestion before removing it.' : 'No likely marks found. You can select an area manually.');
            } catch {
                status(suggestions.length ? 'Review the colored marks. Text detection is unavailable.' : 'Text detection is unavailable. Select an area manually.');
            }
            renderReview();
        }

        function rotate() {
            const source = current().source;
            const output = canvas(source.height, source.width);
            const ctx = output.getContext('2d');
            ctx.translate(output.width, 0);
            ctx.rotate(Math.PI / 2);
            ctx.drawImage(source, 0, 0);
            suggestions = [];
            edit(output);
        }

        async function startCamera() {
            if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable. You can add photos.');
            try {
                camera = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:'environment' } }, audio:false });
            } catch {
                throw new Error('Camera access was blocked or unavailable. You can add photos.');
            }
            field('camera-video').srcObject = camera;
            field('camera-dialog').showModal();
        }

        function stopCamera() {
            camera?.getTracks().forEach(track => track.stop());
            camera = null;
            field('camera-video').srcObject = null;
        }

        function capture() {
            const video = field('camera-video');
            if (!video.videoWidth) return status('Wait for the camera to start.');
            const output = canvas(video.videoWidth, video.videoHeight);
            output.getContext('2d').drawImage(video, 0, 0);
            add(output);
            render();
            status('Page captured.');
        }

        function signatureType() {
            const type = field('signature-type').value;
            pad.hidden = type !== 'draw';
            field('signature-text').hidden = type !== 'type';
            field('signature-file').hidden = type !== 'upload';
            control('clear-signature').hidden = type !== 'draw';
            field('signature-status').textContent = '';
        }

        async function buildSignature() {
            const type = field('signature-type').value;
            if (type === 'upload') {
                const image = field('signature-file').files[0];
                if (!image) throw new Error('Choose a signature image.');
                const url = URL.createObjectURL(image);
                try {
                    const result = new Image();
                    result.src = url;
                    await result.decode();
                    return result;
                } finally { URL.revokeObjectURL(url); }
            }
            if (type === 'type') {
                const name = field('signature-text').value.trim();
                if (!name) throw new Error('Type your name first.');
                const output = canvas(640, 145);
                const ctx = output.getContext('2d');
                ctx.font = 'italic 94px cursive';
                ctx.fillStyle = '#182342';
                ctx.fillText(name, 12, 105, 616);
                return trimSignature(output);
            }
            if (!drew) throw new Error('Draw a signature first.');
            return trimSignature(pad);
        }

        function trimSignature(source) {
            const pixels = source.getContext('2d').getImageData(0,0,source.width,source.height).data;
            let left = source.width, top = source.height, right = 0, bottom = 0;
            for (let y = 0; y < source.height; y++) {
                for (let x = 0; x < source.width; x++) {
                    if (!pixels[(y*source.width+x)*4+3]) continue;
                    left=Math.min(left,x); top=Math.min(top,y); right=Math.max(right,x); bottom=Math.max(bottom,y);
                }
            }
            const output = canvas(Math.max(1,right-left+1),Math.max(1,bottom-top+1));
            output.getContext('2d').drawImage(source,-left,-top);
            return output;
        }

        function placeSignature(box) {
            const output = copy(current().source);
            const w = box.width * output.width;
            const h = box.height * output.height;
            const ratio = Math.min(w/signature.width,h/signature.height);
            output.getContext('2d').drawImage(signature, box.x*output.width,box.y*output.height,signature.width*ratio,signature.height*ratio);
            signature = null;
            suggestions = [];
            edit(output);
        }

        async function makePDF(scans, searchable) {
            await component('vendor/pdf-lib.min.js');
            const { PDFDocument, StandardFonts, pushGraphicsState, popGraphicsState, setTextRenderingMode, TextRenderingMode } = window.PDFLib;
            const pdf = await PDFDocument.create();
            const font = searchable ? await pdf.embedFont(StandardFonts.Helvetica) : null;
            for (const [index, scan] of scans.entries()) {
                status('Building PDF page ' + (index + 1) + ' of ' + scans.length + '…');
                const image = await pdf.embedJpg(scan.toDataURL('image/jpeg', .9));
                const scale = 842 / Math.max(scan.width,scan.height);
                const width = scan.width * scale, height = scan.height * scale;
                const page = pdf.addPage([width,height]);
                page.drawImage(image,{ x:0,y:0,width,height });
                if (!font) continue;
                const { lines } = await recognize(scan);
                page.pushOperators(pushGraphicsState(),setTextRenderingMode(TextRenderingMode.Invisible));
                for (const { bbox, text } of lines) {
                    const content = text.replace(/[^\x20-\x7E\u00A0-\u00FF]/g,' ').trim();
                    if (content) page.drawText(content,{ x:bbox.x0*scale,y:height-bbox.y1*scale,size:Math.max(1,(bbox.y1-bbox.y0)*scale*.75),font });
                }
                page.pushOperators(popGraphicsState());
            }
            return new Blob([await pdf.save()],{ type:'application/pdf' });
        }

        async function makeWord(scans, format) {
            await component('vendor/docx.js');
            const { Document, Packer, Paragraph, ImageRun, TextRun } = window.docx;
            const sections = [];
            for (const [index, scan] of scans.entries()) {
                status('Building Word page ' + (index + 1) + ' of ' + scans.length + '…');
                const children = [];
                if (format !== 'docx-edit') {
                    const data = await (await fetch(scan.toDataURL('image/jpeg',.9))).arrayBuffer();
                    const scale = Math.min(600/scan.width,820/scan.height);
                    children.push(new Paragraph({ children:[new ImageRun({ type:'jpg', data:new Uint8Array(data), transformation:{ width:Math.round(scan.width*scale),height:Math.round(scan.height*scale) } })] }));
                }
                if (format !== 'docx-images') {
                    for (const line of (await recognize(scan)).text.trim().split(/\r?\n/)) {
                        if (line.trim()) children.push(new Paragraph({ children:[new TextRun(line)] }));
                    }
                }
                sections.push({ children:children.length ? children : [new Paragraph('')] });
            }
            return Packer.toBlob(new Document({ sections }));
        }

        async function download() {
            const format = field('format').value;
            const name = field('name').value.trim().replace(/[\\/:*?"<>|\u0000-\u001F]/g,'_') || 'TBZ scan';
            const scans = pages.map(renderPage);
            const word = format.startsWith('docx');
            const output = word ? await makeWord(scans,format) : await makePDF(scans,format==='searchable');
            const url = URL.createObjectURL(output);
            const link = document.createElement('a');
            link.href = url;
            link.download = name + (word ? '.docx' : '.pdf');
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url),30000);
            status('Download ready.');
        }

        async function work(action) {
            if (busy) return;
            busy = true;
            render();
            try { await action(); }
            catch (error) { status(error?.message || 'The scanner could not finish.'); }
            finally { busy = false; render(); }
        }

        const fileInput = root.querySelector('[data-input=photos]');
        fileInput.addEventListener('change', () => {
            const files = [...fileInput.files];
            fileInput.value = '';
            if (!files.length) return;
            work(async () => {
                let added = 0;
                for (const file of files) {
                    try { add(await readImage(file)); added++; } catch { /* Continue with readable pages. */ }
                }
                status('Added ' + added + ' of ' + files.length + ' photos.');
            });
        });

        field('camera-dialog').addEventListener('close',stopCamera);
        field('signature-type').addEventListener('change',signatureType);
        field('filter').addEventListener('change', () => {
            remember(current());
            current().filter=field('filter').value;
            render(false);
        });
        field('brightness').addEventListener('change', () => {
            remember(current());
            current().brightness=Number(field('brightness').value);
            render(false);
        });

        pad.addEventListener('pointerdown', event => {
            const p = point(event,pad);
            pad.setPointerCapture(event.pointerId);
            signaturePad.strokeStyle='#182342';
            signaturePad.lineWidth=5;
            signaturePad.lineCap='round';
            signaturePad.beginPath();
            signaturePad.moveTo(p.x*pad.width,p.y*pad.height);
            drawing=true;
        });
        pad.addEventListener('pointermove', event => {
            if (!drawing) return;
            const p=point(event,pad);
            signaturePad.lineTo(p.x*pad.width,p.y*pad.height);
            signaturePad.stroke();
            drew=true;
        });
        for (const event of ['pointerup','pointercancel']) pad.addEventListener(event, () => { drawing=false; });

        preview.addEventListener('pointerdown', event => {
            if (!mode || busy) return;
            preview.setPointerCapture(event.pointerId);
            start = point(event,preview);
        });
        preview.addEventListener('pointermove', event => {
            if (!start || mode === 'corners') return;
            renderOverlay(boxFromPoints(start,point(event,preview)));
        });
        preview.addEventListener('pointercancel', () => { start=null; renderOverlay(); });
        preview.addEventListener('pointerup', event => {
            if (!start || !mode || busy) return;
            const end = point(event,preview);
            const box = boxFromPoints(start,end);
            start = null;
            if (mode === 'corners') {
                corners.push(end);
                if (corners.length === 4) {
                    try { edit(perspective(current().source,corners)); }
                    catch (error) { status(error.message); corners=[]; }
                }
                renderOverlay();
            } else if (box.width > .005 && box.height > .005) {
                if (mode === 'place') placeSignature(box);
                else {
                    suggestions.push({ ...box,label:'Selected area' });
                    setMode('');
                    renderReview();
                    status('Approve the selected area to remove it.');
                }
            }
        });

        root.addEventListener('click', event => {
            const button = event.target.closest('button[data-action]');
            if (!button || busy) return;
            const index = Number(button.dataset.index);
            switch (button.dataset.action) {
                case 'upload': fileInput.click(); return;
                case 'camera': work(startCamera); return;
                case 'capture': capture(); return;
                case 'close-camera': field('camera-dialog').close(); return;
                case 'page': selected=index; break;
                case 'earlier': case 'later': {
                    const next = selected + (button.dataset.action === 'earlier' ? -1 : 1);
                    if (next < 0 || next >= pages.length) return;
                    [pages[next], pages[selected]] = [pages[selected], pages[next]];
                    selected=next;
                    break;
                }
                case 'delete': pages.splice(selected,1); selected=Math.max(0,Math.min(selected,pages.length-1)); break;
                case 'undo': {
                    const page = current();
                    if (!page?.history.length) return status('There are no changes to undo.');
                    Object.assign(page,page.history.pop());
                    break;
                }
                case 'corners': suggestions=[]; setMode('corners','Tap four corners in order, starting at the top left and moving clockwise.'); renderReview(); return;
                case 'area': setMode('area','Drag around the area you want to remove.'); return;
                case 'detect': work(detect); return;
                case 'rotate': rotate(); return;
                case 'approve': {
                    if (!suggestions[index]) return;
                    const output = copy(current().source);
                    clearBox(output,suggestions[index]);
                    suggestions.splice(index,1);
                    edit(output);
                    status('Mark removed. Use Undo to restore it.');
                    return;
                }
                case 'keep': suggestions.splice(index,1); renderReview(); return;
                case 'discard': break;
                case 'signature': signatureType(); field('signature-dialog').showModal(); return;
                case 'close-signature': field('signature-dialog').close(); return;
                case 'clear-signature': signaturePad.clearRect(0,0,pad.width,pad.height); drew=false; return;
                case 'place-signature':
                    buildSignature().then(result => {
                        signature=result;
                        field('signature-dialog').close();
                        setMode('place','Drag a box where you want the signature.');
                    }).catch(error => { field('signature-status').textContent=error.message; });
                    return;
                case 'export': work(download); return;
                default: return;
            }
            suggestions=[];
            setMode('');
            render();
        });
        window.addEventListener('pagehide',stopCamera);
        render();
    }

    document.querySelectorAll('.tbz-scanner').forEach(setup);
})();

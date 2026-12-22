(() => {
    'use strict';

    const wgsl = `
        struct Vertex { @builtin(position) position: vec4f, @location(0) uv: vec2f }
        @vertex fn vertex(@builtin(vertex_index) i: u32) -> Vertex {
            let p = array<vec2f,3>(vec2f(-1,-1), vec2f(3,-1), vec2f(-1,3))[i];
            return Vertex(vec4f(p,0,1), vec2f((p.x+1)*0.5,(1-p.y)*0.5));
        }
        @group(0) @binding(0) var image: texture_external;
        @group(0) @binding(1) var imageSampler: sampler;
        @group(0) @binding(2) var<uniform> settings: vec4f;
        fn pixel(uv: vec2f) -> vec3f { return textureSampleBaseClampToEdge(image,imageSampler,uv).rgb; }
        @fragment fn fragment(in: Vertex) -> @location(0) vec4f {
            let mode = settings.w;
            let eyeOffset = vec2f(.008, 0);
            if (mode == 3.0) {
                let left = dot(pixel(in.uv - eyeOffset), vec3f(.2126,.7152,.0722));
                let right = dot(pixel(in.uv + eyeOffset), vec3f(.2126,.7152,.0722));
                return vec4f(left,right,right,1);
            }
            if (mode == 4.0) {
                let eye = select(-1.0,1.0,in.uv.x >= .5);
                let p = vec2f(fract(in.uv.x * 2.0),in.uv.y) + eye * eyeOffset;
                return vec4f(pixel(p),1);
            }
            if (mode == 2.0) {
                let c = pixel(in.uv);
                let exposed = pow(max(c,vec3f(0)),vec3f(1.16))*1.48;
                let mapped = exposed*(2.51*exposed+.03)/(exposed*(2.43*exposed+.59)+.14);
                return vec4f(clamp(mapped,vec3f(0),vec3f(1)),1);
            }
            let dx = vec2f(settings.x,0);
            let dy = vec2f(0,settings.y);
            let a = pixel(in.uv-dy); let b = pixel(in.uv-dx);
            let c = pixel(in.uv); let d = pixel(in.uv+dx); let e = pixel(in.uv+dy);
            let lo = min(c,min(min(a,b),min(d,e)));
            let hi = max(c,max(max(a,b),max(d,e)));
            let contrast = max(max(hi.r-lo.r,hi.g-lo.g),hi.b-lo.b);
            let detail = c-(a+b+d+e)*0.25;
            return vec4f(clamp(c + detail * settings.z * (1-smoothstep(0.11,0.55,contrast)),max(lo-vec3f(0.012),vec3f(0)),min(hi+vec3f(0.012),vec3f(1))),1);
        }`;

    const glVertex = `#version 300 es
        out vec2 uv;
        void main() {
          vec2 p = vec2(float((gl_VertexID << 1) & 2),float(gl_VertexID & 2));
          uv = vec2(p.x,1.0-p.y);
          gl_Position = vec4(p*2.0-1.0,0,1);
        }`;
    const glFragment = `#version 300 es
        precision highp float;
        uniform sampler2D frame;
        uniform vec4 settings;
        in vec2 uv;
        out vec4 outputColor;
        vec3 pixel(vec2 p) { return texture(frame,p).rgb; }
        void main() {
          float mode=settings.w;
          vec2 eyeOffset=vec2(.008,0.);
          if (mode==3.) {
            float left=dot(pixel(uv-eyeOffset),vec3(.2126,.7152,.0722));
            float right=dot(pixel(uv+eyeOffset),vec3(.2126,.7152,.0722));
            outputColor=vec4(left,right,right,1.);
            return;
          }
          if (mode==4.) {
            float eye=uv.x>=.5?1.:-1.;
            outputColor=vec4(pixel(vec2(fract(uv.x*2.),uv.y)+eye*eyeOffset),1.);
            return;
          }
          if (mode==2.) {
            vec3 exposed=pow(max(pixel(uv),vec3(0.)),vec3(1.16))*1.48;
            vec3 mapped=exposed*(2.51*exposed+.03)/(exposed*(2.43*exposed+.59)+.14);
            outputColor=vec4(clamp(mapped,0.,1.),1.);
            return;
          }
          vec2 dx=vec2(settings.x,0), dy=vec2(0,settings.y);
          vec3 a=pixel(uv-dy),b=pixel(uv-dx),c=pixel(uv),d=pixel(uv+dx),e=pixel(uv+dy);
          vec3 lo=min(c,min(min(a,b),min(d,e))), hi=max(c,max(max(a,b),max(d,e)));
          vec3 range=hi-lo;
          float contrast=max(max(range.r,range.g),range.b);
          vec3 detail=c-(a+b+d+e)*.25;
          outputColor=vec4(clamp(c+detail*settings.z*(1.0-smoothstep(.11,.55,contrast)),max(lo-.012,vec3(0)),min(hi+.012,vec3(1))),1);
        }`;

    function canvasSize(canvas, video, maxSize) {
        const density = Math.min(devicePixelRatio || 1, 2);
        const width = Math.min(video.videoWidth, video.clientWidth * density || video.videoWidth, maxSize);
        const height = Math.min(video.videoHeight, video.clientHeight * density || video.videoHeight, maxSize);
        const scale = Math.min(width / video.videoWidth, height / video.videoHeight);
        const w = Math.max(1, Math.floor(video.videoWidth * scale));
        const h = Math.max(1, Math.floor(video.videoHeight * scale));
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
    }

    function bounded(work, dispose = () => {}) {
        return new Promise((resolve, reject) => {
            let timedOut = false;
            const timeout = setTimeout(() => {
                timedOut = true;
                reject(new Error('Graphics device did not respond'));
            }, 1500);
            work.then(result => {
                clearTimeout(timeout);
                if (timedOut) dispose(result);
                else resolve(result);
            }, error => {
                clearTimeout(timeout);
                reject(error);
            });
        });
    }

    async function webGPU(canvas, failed) {
        if (!navigator.gpu) return null;
        let device;
        try {
            const adapter = await bounded(navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }));
            if (!adapter || adapter.info?.isFallbackAdapter) return null;
            const maxTextureDimension2D = Math.min(16384, adapter.limits.maxTextureDimension2D);
            device = await bounded(adapter.requestDevice({ requiredLimits: { maxTextureDimension2D } }), late => late.destroy());
            const context = canvas.getContext('webgpu');
            if (!context) throw new Error('WebGPU canvas unavailable');
            const format = navigator.gpu.getPreferredCanvasFormat();
            context.configure({ device, format, alphaMode: 'opaque' });
            const module = device.createShaderModule({ code: wgsl });
            const pipeline = await bounded(device.createRenderPipelineAsync({
                layout: 'auto', vertex: { module, entryPoint: 'vertex' },
                fragment: { module, entryPoint: 'fragment', targets: [{ format }] },
                primitive: { topology: 'triangle-list' },
            }));
            const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
            const uniform = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
            const data = new Float32Array(4);
            let stopped = false;
            const error = event => { event.preventDefault(); if (!stopped) failed(); };
            device.addEventListener('uncapturederror', error);
            device.lost.then(() => { if (!stopped) failed(); });
            return {
                name: 'WebGPU',
                draw(video, mode) {
                    if (video.videoWidth > device.limits.maxTextureDimension2D || video.videoHeight > device.limits.maxTextureDimension2D) throw new Error('Frame exceeds shader texture limit');
                    canvasSize(canvas, video, device.limits.maxTextureDimension2D);
                    data[0] = 1 / video.videoWidth;
                    data[1] = 1 / video.videoHeight;
                    data[2] = .72;
                    data[3] = mode;
                    device.queue.writeBuffer(uniform, 0, data);
                    const image = device.importExternalTexture({ source: video });
                    const bind = device.createBindGroup({
                        layout: pipeline.getBindGroupLayout(0), entries: [
                            { binding: 0, resource: image }, { binding: 1, resource: sampler },
                            { binding: 2, resource: { buffer: uniform } },
                        ],
                    });
                    const encoder = device.createCommandEncoder();
                    const pass = encoder.beginRenderPass({ colorAttachments: [
                        { view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] },
                    ] });
                    pass.setPipeline(pipeline);
                    pass.setBindGroup(0, bind);
                    pass.draw(3);
                    pass.end();
                    device.queue.submit([encoder.finish()]);
                },
                destroy() {
                    stopped = true;
                    device.removeEventListener('uncapturederror', error);
                    uniform.destroy();
                    context.unconfigure();
                    device.destroy();
                },
            };
        } catch {
            device?.destroy();
            return null;
        }
    }

    function webGL(canvas, failed) {
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true });
        if (!gl) return null;
        const shaders = [];
        const program = gl.createProgram();
        function compile(type, code) {
            const shader = gl.createShader(type);
            shaders.push(shader);
            gl.shaderSource(shader, code);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Cinema shader did not compile');
            gl.attachShader(program, shader);
        }
        try {
            compile(gl.VERTEX_SHADER, glVertex);
            compile(gl.FRAGMENT_SHADER, glFragment);
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Cinema shader did not link');
        } catch {
            shaders.forEach(shader => gl.deleteShader(shader));
            gl.deleteProgram(program);
            return null;
        }
        shaders.forEach(shader => { gl.detachShader(program, shader); gl.deleteShader(shader); });
        const texture = gl.createTexture();
        const buffer = gl.createVertexArray();
        const settings = gl.getUniformLocation(program, 'settings');
        const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        const loss = event => { event.preventDefault(); failed(); };
        canvas.addEventListener('webglcontextlost', loss);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        let previousWidth = 0;
        let previousHeight = 0;
        return {
            name: 'WebGL2',
            draw(video, mode) {
                if (video.videoWidth > max || video.videoHeight > max || gl.isContextLost()) throw new Error('Frame or device unavailable to WebGL2');
                canvasSize(canvas, video, max);
                gl.viewport(0, 0, canvas.width, canvas.height);
                gl.useProgram(program);
                gl.bindVertexArray(buffer);
                gl.bindTexture(gl.TEXTURE_2D, texture);
                if (video.videoWidth !== previousWidth || video.videoHeight !== previousHeight) {
                    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
                    previousWidth = video.videoWidth;
                    previousHeight = video.videoHeight;
                } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
                gl.uniform4f(settings, 1 / previousWidth, 1 / previousHeight, .72, mode);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            },
            destroy() {
                canvas.removeEventListener('webglcontextlost', loss);
                gl.deleteTexture(texture);
                gl.deleteVertexArray(buffer);
                gl.deleteProgram(program);
            },
        };
    }

    function opticalRenderer(canvas) {
        const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
        if (!gl) {
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            return {
                draw(colors, phase) {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    for (const [index, color] of colors.entries()) {
                        const x = canvas.width * (index ? .9 : .1);
                        const y = canvas.height * (.5 + .06 * Math.sin(phase + index));
                        const r = canvas.width * .52;
                        const rgb = color.map(value => Math.round(value * 255)).join(',');
                        const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
                        gradient.addColorStop(0, 'rgba(' + rgb + ',.9)');
                        gradient.addColorStop(1, 'rgba(' + rgb + ',0)');
                        ctx.fillStyle = gradient;
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                    }
                },
                destroy() { ctx.clearRect(0, 0, canvas.width, canvas.height); },
            };
        }

        const fragment = `#version 300 es
            precision mediump float;
            in vec2 uv;
            uniform vec3 edgeLeft, edgeRight;
            uniform float phase;
            out vec4 light;
            float lobe(vec2 p, vec2 center, vec2 scale) {
                vec2 d = (p-center)*scale;
                return exp(-dot(d,d));
            }
            void main() {
                vec2 p=uv;
                float breath=.88+.12*sin(phase);
                p.y += .07*sin(p.x*3.14159+phase*.48);
                float left=lobe(p,vec2(.04,.51),vec2(3.1,2.3));
                float right=lobe(p,vec2(.96,.49),vec2(3.1,2.3));
                float caustic=lobe(p,vec2(.5,.6),vec2(2.5,4.2));
                vec3 tint=edgeLeft*left + edgeRight*right;
                tint += mix(edgeLeft,edgeRight,p.x)*caustic*.32;
                light=vec4(min(tint*1.3,vec3(1.)),breath*min(left+right+caustic*.35,1.));
            }`;
        const program = gl.createProgram();
        const shaders = [];
        try {
            for (const [type, source] of [[gl.VERTEX_SHADER, glVertex], [gl.FRAGMENT_SHADER, fragment]]) {
                const shader = gl.createShader(type);
                shaders.push(shader);
                gl.shaderSource(shader, source);
                gl.compileShader(shader);
                if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Optical shader unavailable');
                gl.attachShader(program, shader);
            }
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Optical program unavailable');
        } catch {
            gl.deleteProgram(program);
            return null;
        } finally {
            for (const shader of shaders) gl.deleteShader(shader);
        }
        const left = gl.getUniformLocation(program, 'edgeLeft');
        const right = gl.getUniformLocation(program, 'edgeRight');
        const time = gl.getUniformLocation(program, 'phase');
        return {
            draw(colors, phase) {
                if (gl.isContextLost()) return;
                gl.viewport(0, 0, canvas.width, canvas.height);
                gl.useProgram(program);
                gl.uniform3fv(left, colors[0]);
                gl.uniform3fv(right, colors[1]);
                gl.uniform1f(time, phase);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            },
            destroy() {
                if (!gl.isContextLost()) gl.clear(gl.COLOR_BUFFER_BIT);
                gl.deleteProgram(program);
            },
        };
    }

    window.tbzOpticalAura = (canvas, getMedia, isEnabled, isPlaying, border) => {
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const renderer = navigator.connection?.saveData ? null : opticalRenderer(canvas);
        const sample = document.createElement('canvas');
        sample.width = 8;
        sample.height = 8;
        const ctx = sample.getContext('2d', { willReadFrequently: true });
        const colors = [[.16, .22, .33], [.32, .21, .15]];
        let target = colors.map(color => [...color]);
        let frame, source, blocked, posterSample, posterURL, sampledAt = -Infinity, paintedAt = -Infinity, phase = 0;

        function palette(media) {
            if (!ctx || !media) return;
            if (media instanceof HTMLImageElement) {
                const url = media.currentSrc || media.src;
                if (url && new URL(url, location.href).origin !== location.origin && /^https?:/.test(url)) {
                    if (posterURL !== url) {
                        posterURL = url;
                        posterSample = new Image();
                        posterSample.crossOrigin = 'anonymous';
                        posterSample.src = url;
                    }
                    media = posterSample;
                }
                if (!media.complete || !media.naturalWidth) return;
            } else if (media.readyState < 2) return;
            if (media === blocked) return;
            if (source !== media) {
                sample.width = 8;
                source = media;
            }
            try {
                ctx.drawImage(media, 0, 0, 8, 8);
                const pixels = ctx.getImageData(0, 0, 8, 8).data;
                target = [0, 6].map(start => {
                    const result = [0, 0, 0];
                    let total = 0;
                    for (let y = 0; y < 8; y++) {
                        for (let x = start; x < start + 2; x++) {
                            const i = (y * 8 + x) * 4;
                            const high = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
                            const low = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
                            const weight = .2 + (high - low) / 140;
                            total += weight;
                            for (let c = 0; c < 3; c++) result[c] += pixels[i + c] * weight;
                        }
                    }
                    return result.map(value => Math.min(1, value / (total * 255) + .08));
                });
            } catch { blocked = media; }
        }

        function draw(now) {
            frame = requestAnimationFrame(draw);
            const music = border?.mode();
            const borderEnabled = music && music !== 'off';
            if ((!isEnabled() && !borderEnabled) || document.hidden || now - paintedAt < 1000 / 65) return;
            if (now - sampledAt > 110) {
                palette(getMedia());
                sampledAt = now;
            }
            if (!reduced.matches && isPlaying() && Number.isFinite(paintedAt)) phase += Math.min(now - paintedAt, 50) / 1250;
            paintedAt = now;
            colors.forEach((color, side) => color.forEach((value, c) => {
                color[c] = value + (target[side][c] - value) * (reduced.matches ? 1 : .075);
            }));
            if (isEnabled()) renderer?.draw(colors, phase);
            if (borderEnabled && isPlaying() && !reduced.matches) {
                let bands = border.bands();
                if (!bands && border.embed()) {
                    const clock = border.time();
                    const peak = border.peak(clock);
                    bands = [
                        .18 + .24 * (.5 + .5 * Math.sin(clock * 6.8)) ** 3 + .32 * peak,
                        .24 + .26 * (.5 + .5 * Math.sin(clock * 2.2 + phase)),
                        .12 + .32 * (.5 + .5 * Math.sin(clock * 13.2)) ** 5 + .22 * peak,
                    ];
                }
                const gain = music === 'max' ? 1.45 : 1;
                const [bass, mid, high] = (bands || [0,0,0]).map(value => Math.min(1, gain * value));
                const style = border.node.style;
                style.setProperty('--tbz-music-left', 'rgb(' + colors[0].map(v => Math.round(v * 255)).join(' ') + ')');
                style.setProperty('--tbz-music-right', 'rgb(' + colors[1].map(v => Math.round(v * 255)).join(' ') + ')');
                style.setProperty('--tbz-music-bass', (1 + 1.8 * bass).toFixed(3));
                style.setProperty('--tbz-music-mid', (1 + 1.25 * mid).toFixed(3));
                style.setProperty('--tbz-music-rim', (.16 + .55 * high).toFixed(3));
            }
        }
        frame = requestAnimationFrame(draw);
        return () => {
            cancelAnimationFrame(frame);
            renderer?.destroy();
        };
    };

    window.tbzCinemaGPU = async (failed, webGLOnly = false) => {
        if ((navigator.deviceMemory && navigator.deviceMemory <= 2) || navigator.connection?.saveData) return null;
        let canvas = document.createElement('canvas');
        let renderer = webGLOnly ? null : await webGPU(canvas, failed);
        if (!renderer) {
            canvas = document.createElement('canvas');
            renderer = webGL(canvas, failed);
        }
        if (!renderer) return null;
        canvas.className = 'tbz-shader-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.hidden = true;
        return { ...renderer, canvas };
    };
})();

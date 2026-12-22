export function isAppleMobileBrowser(nav?: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>): boolean {
  return !!nav && (/iP(?:ad|hone|od)/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1));
}

export class WebGLContextError extends Error {
  name = 'WebGLContextError';
}

export function openWebGL(canvas: HTMLCanvasElement, options: WebGLContextAttributes): WebGL2RenderingContext {
  let status = '';
  const onCreationError = (event: Event) => { status = (event as WebGLContextEvent).statusMessage; };
  canvas.addEventListener('webglcontextcreationerror', onCreationError);
  try {
    const context = canvas.getContext('webgl2', options);
    if (!context) throw new WebGLContextError(status || 'The browser could not create a WebGL 2 context.');
    return context;
  } finally {
    canvas.removeEventListener('webglcontextcreationerror', onCreationError);
  }
}

export function watchContextLoss(canvas: HTMLCanvasElement, fail: (error: Error) => void): () => void {
  const onLoss = (event: Event) => fail(new WebGLContextError(
    (event as WebGLContextEvent).statusMessage || 'The browser reported a lost WebGL context (webglcontextlost).',
  ));
  canvas.addEventListener('webglcontextlost', onLoss);
  return () => canvas.removeEventListener('webglcontextlost', onLoss);
}

/** Called after first draw and LOD changes, where WebGL may report an error without throwing. */
export function checkWebGL(context: WebGL2RenderingContext): void {
  const code = context.getError();
  if (code === context.NO_ERROR) return;
  const names: Record<number, string> = {
    [context.INVALID_ENUM]: 'INVALID_ENUM',
    [context.INVALID_VALUE]: 'INVALID_VALUE',
    [context.INVALID_OPERATION]: 'INVALID_OPERATION',
    [context.INVALID_FRAMEBUFFER_OPERATION]: 'INVALID_FRAMEBUFFER_OPERATION',
    [context.OUT_OF_MEMORY]: 'OUT_OF_MEMORY',
    [context.CONTEXT_LOST_WEBGL]: 'CONTEXT_LOST_WEBGL',
  };
  throw new WebGLContextError(`WebGL reported ${names[code] ?? 'an error'} (0x${code.toString(16).toUpperCase()}).`);
}

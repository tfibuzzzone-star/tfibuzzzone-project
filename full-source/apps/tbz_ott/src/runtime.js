const config = globalThis.TBZ_OTT_CONFIG;

export const runtime = {
  mediaBase: config?.mediaBase ?? '/media/',
  apiBase: config?.apiBase ?? '/api/',
  restNonce: config?.restNonce ?? '',
  accountUi: config?.accountUi ?? true,
  hls: config?.hls ?? true,
};

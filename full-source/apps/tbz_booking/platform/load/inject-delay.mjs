// TEST-ONLY regression injector for the steady-load gate (B-018). Never loaded by the product.
// holds-steady.mjs preloads it into the API process (NODE_OPTIONS=--import) only when STEADY_INJECT_HOLD_DELAY_MS
// is set; it then delays every POST /v1/holds by that many milliseconds before the API sees the request, to prove
// the gate still fails on a real slowdown. Off by default: without TBZ_TEST_HOLD_DELAY_MS it changes nothing.
import http from 'node:http';

const delay = Number(process.env.TBZ_TEST_HOLD_DELAY_MS ?? 0);
if (delay > 0) {
  const original = http.createServer;
  http.createServer = function createServer(...args) {
    const i = args.findIndex((a) => typeof a === 'function');
    if (i >= 0) {
      const handler = args[i];
      args[i] = function delayed(req, res) {
        if (req.method === 'POST' && req.url?.startsWith('/v1/holds')) setTimeout(() => handler.call(this, req, res), delay);
        else handler.call(this, req, res);
      };
    }
    return original.apply(this, args);
  };
  process.stderr.write(`[inject-delay] TEST ONLY: every POST /v1/holds delayed by ${delay} ms\n`);
}

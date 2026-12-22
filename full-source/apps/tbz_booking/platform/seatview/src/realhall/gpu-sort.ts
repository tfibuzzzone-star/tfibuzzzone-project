// WebGPU depth sort for the WebGL renderer. The worker reads back indices only, leaving the render context alone.
export type GpuSort = (centres: Float32Array, direction: number[]) => Promise<Float32Array>;

/** Self-contained so it can run inside the existing blob worker. */
export async function createGpuSort(): Promise<GpuSort | null> {
  const gpu = (navigator as Navigator & { gpu?: any }).gpu;
  const adapter = await gpu?.requestAdapter({ powerPreference: 'low-power' });
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  let lost = false;
  device.lost.then(() => { lost = true; });
  const module = device.createShaderModule({ code: `
    struct Params { direction: vec3f, count: u32, stage: u32, step: u32 }
    struct Entry { depth: f32, index: u32 }
    @group(0) @binding(0) var<storage, read> points: array<f32>;
    @group(0) @binding(1) var<storage, read_write> keys: array<Entry>;
    @group(0) @binding(2) var<uniform> params: Params;
    @compute @workgroup_size(128)
    fn seed(@builtin(global_invocation_id) work: vec3u) {
      let i = work.x;
      if (i >= arrayLength(&keys)) { return; }
      var depth = -3.402823e38;
      if (i < params.count) {
        depth = dot(vec3f(points[i * 3u], points[i * 3u + 1u], points[i * 3u + 2u]), params.direction);
      }
      keys[i] = Entry(depth, i);
    }
    @compute @workgroup_size(128)
    fn sort(@builtin(global_invocation_id) work: vec3u) {
      let i = work.x;
      let j = i ^ params.step;
      if (i >= arrayLength(&keys) || j <= i) { return; }
      let a = keys[i];
      let b = keys[j];
      let before = a.depth > b.depth || (a.depth == b.depth && a.index < b.index);
      if (before != ((i & params.stage) == 0u)) {
        keys[i] = b;
        keys[j] = a;
      }
    }` });
  const bindings = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: 4, buffer: { type: 'read-only-storage' } },
    { binding: 1, visibility: 4, buffer: { type: 'storage' } },
    { binding: 2, visibility: 4, buffer: { type: 'uniform', hasDynamicOffset: true } },
  ] });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [bindings] });
  const [seed, sort] = await Promise.all(['seed', 'sort'].map((entryPoint) =>
    device.createComputePipelineAsync({ layout, compute: { module, entryPoint } })));
  const stride = device.limits.minUniformBufferOffsetAlignment;
  return async (centres, direction) => {
    if (lost) throw new Error('WebGPU sorting device lost');
    const count = centres.length / 3;
    const size = 2 ** Math.ceil(Math.log2(Math.max(1, count)));
    const stages: [number, number][] = [[0, 0]];
    for (let span = 2; span <= size; span *= 2) {
      for (let step = span / 2; step >= 1; step /= 2) stages.push([span, step]);
    }
    const data = new ArrayBuffer(stages.length * stride);
    const params = new DataView(data);
    stages.forEach(([span, step], index) => {
      const at = index * stride;
      direction.forEach((component, i) => params.setFloat32(at + i * 4, component, true));
      params.setUint32(at + 12, count, true);
      params.setUint32(at + 16, span, true);
      params.setUint32(at + 20, step, true);
    });
    const points = device.createBuffer({ size: Math.max(12, centres.byteLength), usage: 128 | 8 });
    const keys = device.createBuffer({ size: size * 8, usage: 128 | 4 });
    const uniforms = device.createBuffer({ size: data.byteLength, usage: 64 | 8 });
    const readback = device.createBuffer({ size: Math.max(8, count * 8), usage: 1 | 8 });
    try {
      device.queue.writeBuffer(points, 0, centres);
      device.queue.writeBuffer(uniforms, 0, data);
      const group = device.createBindGroup({ layout: bindings, entries: [
        { binding: 0, resource: { buffer: points } },
        { binding: 1, resource: { buffer: keys } },
        { binding: 2, resource: { buffer: uniforms, size: 32 } },
      ] });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      for (let i = 0; i < stages.length; i++) {
        pass.setPipeline(i === 0 ? seed : sort);
        pass.setBindGroup(0, group, [i * stride]);
        pass.dispatchWorkgroups(Math.ceil(size / 128));
      }
      pass.end();
      encoder.copyBufferToBuffer(keys, 0, readback, 0, Math.max(8, count * 8));
      device.queue.submit([encoder.finish()]);
      await readback.mapAsync(1);
      const sorted = new Uint32Array(readback.getMappedRange());
      return Float32Array.from({ length: count }, (_, i) => sorted[i * 2 + 1]);
    } finally {
      for (const buffer of [points, keys, uniforms, readback]) buffer.destroy();
    }
  };
}

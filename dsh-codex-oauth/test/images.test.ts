import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { apply } from '../src/host/images.ts'
import { toolName } from '../src/shared/contract.ts'

const png = { data: Buffer.alloc(4), format: 'png', width: 1, height: 1, transparent: false }
const id = (hex: string) => 'sha256:' + hex.repeat(64)
const attachment = { attachmentId: id('a'), mediaType: 'image/png', bytes: png.data.length,
  width: 1, height: 1, name: 'codex-image.png' }
const signal = new AbortController().signal

function imageTool(services: object = {}) {
  let registered: unknown
  apply({ get() { return undefined }, on() {}, inject() {},
    attachments: { imageLimits: { maxImageBytes: 1024 }, async saveImage() { return attachment } },
    antonovCodex: { async generate() { return { images: [png] } } }, ...services,
    tools: { register(tool: unknown) { registered = tool } } } as unknown as Context)
  return registered as {
    name: string
    parameters: { required: string[]; properties: Record<string, unknown> }
    execute(input: Record<string, unknown>,
      context: { signal: AbortSignal; agent?: { session: { id: string; header?: { cwd: string } } } }): Promise<{
      images: { attachment: typeof attachment; workspaceWarning?: string }[]
      actual: { n: number; quality?: string }; warnings: string[]
    }>
    output: {
      render(input: Record<string, unknown>, result: unknown): unknown[]
      presentationMeta(input: Record<string, unknown>, result: unknown): unknown
    }
  }
}

test('type and prompt are required and a minimal generation publishes one native PNG', async () => {
  const tool = imageTool({
    antonovCodex: { async generate(prompt: string, received: AbortSignal, options: object) {
      assert.equal(prompt, 'test prompt')
      assert.equal(received, signal)
      assert.deepEqual(options, { inputs: [] })
      return { images: [png] }
    } },
    attachments: { imageLimits: { maxImageBytes: 1024 }, async saveImage(image: unknown) {
      assert.deepEqual(image, { data: png.data, mediaType: 'image/png', name: 'codex-image.png' })
      return attachment
    } },
  })
  assert.equal(tool.name, toolName)
  assert.deepEqual(tool.parameters.required, ['type', 'prompt'])
  assert.deepEqual(Object.keys(tool.parameters.properties), ['type', 'prompt', 'image_ids', 'size', 'quality', 'background', 'n', 'output', 'model'])
  assert.deepEqual((tool.parameters.properties.type as { enum: string[] }).enum, ['generation', 'edit'])
  const args = { type: 'generation', prompt: ' test prompt ' }
  const result = await tool.execute(args, { signal })
  assert.deepEqual(result.images, [{ attachment, format: 'png', width: 1, height: 1, transparent: false, workspaceWarning: 'unavailable' }])
  assert.equal(result.actual.n, 1)
  assert.deepEqual(result.warnings, [])
  assert.deepEqual(tool.output.render(args, result)[0], { type: 'image', attachment })
})

test('invalid options and former selectors fail before storage and transport', async () => {
  const tool = imageTool({ get() { assert.fail('unexpected lookup') },
    antonovCodex: { generate() { assert.fail('unexpected request') } } })
  for (const source of ['image.png', 'turn:1', '/path/image.png', 'a'.repeat(64), 'sha256:abc', id('A')]) {
    await assert.rejects(tool.execute({ type: 'edit', prompt: 'edit', image_ids: [source] }, { signal }), /sha256/)
  }
  await assert.rejects(tool.execute({ prompt: 'draw' }, { signal }), /missing required property "type"/)
  await assert.rejects(tool.execute({ type: 'generate', prompt: 'draw' }, { signal }), /invalid arguments.*type/)
  for (const args of [{}, { image_ids: [] }]) {
    await assert.rejects(tool.execute({ type: 'edit', prompt: 'edit', ...args }, { signal }), /edit.*image_ids/i)
  }
  const invalid = [
    [{ source: id('a') }, /Unknown image tool argument/],
    [{ operation: 'edit' }, /Unknown image tool argument/],
    [{ references: [] }, /Unknown image tool argument/],
    [{ transparent_background: true }, /Unknown image tool argument/],
    [{ image_ids: [id('a'), id('a')] }, /only once/],
    [{ image_ids: ['a', 'b', 'c', 'd', 'e', 'f'].map(id) }, /five/],
    [{ n: 0 }, /positive integer/],
    [{ n: 1.5 }, /integer/],
    [{ size: '0x1024' }, /size/],
    [{ output: { format: 'gif', frame_count: 17 } }, /frame_count/],
    [{ output: { format: 'gif', frame_duration_ms: 19 } }, /frame_duration_ms/],
    [{ model: 'unverified-model' }, /model/],
  ] as const
  for (const [args, error] of invalid) await assert.rejects(tool.execute({ type: 'generation', prompt: 'draw', ...args }, { signal }), error)
  for (const prompt of ['', '   ', 'x'.repeat(8001)]) {
    await assert.rejects(tool.execute({ type: 'generation', prompt }, { signal }), /prompt/)
  }
})

test('IDs resolve from current-chat attachments and successful read_image in requested order', async () => {
  const portrait = { ...attachment, attachmentId: id('b'), name: 'image.png' }
  const reference = { ...portrait, attachmentId: id('c') }
  const read = { ...portrait, attachmentId: id('d') }
  const ignored = { ...portrait, attachmentId: id('e') }
  const ptc = { ...portrait, attachmentId: id('0') }
  const asImage = (ref: typeof portrait) => ({ type: 'image', attachment: ref })
  const events = [
    { type: 'user/message', data: { source: { kind: 'user' }, content: [asImage(reference), asImage(portrait)] } },
    { type: 'tool/call', data: { callId: 'read', name: 'read_image' } },
    { type: 'tool/result', data: { message: { source: { callId: 'read' }, content: [asImage(read)] } } },
    { type: 'tool/call', data: { callId: 'failed', name: 'read_image' } },
    { type: 'tool/result', data: { message: { source: { callId: 'failed' }, isError: true, content: [asImage(ignored)] } } },
    { type: 'tool/ptc-dispatch', data: { name: 'read_image', isError: false, content: [asImage(ptc)] } },
    { type: 'tool/call', data: { callId: 'generated', name: toolName } },
    { type: 'tool/result', data: { message: { source: { callId: 'generated' }, content: [asImage(attachment)] } } },
  ]
  let reads = 0
  const prompts: string[] = []
  const tool = imageTool({
    get(service: string) {
      if (service !== 'sessionQuery') return undefined
      return { async observeSession(sessionId: string, options: object) {
        assert.equal(sessionId, 'active-chat')
        assert.deepEqual(options, { signal, projectionMode: 'none' })
        return { events, [Symbol.dispose]() {} }
      } }
    },
    attachments: { imageLimits: { maxImageBytes: 1024, maxMessageImageBytes: 1024,
      maxImagesPerMessage: 5, maxImagePixels: 1024, maxImageDimension: 32, mediaTypes: ['image/png'] },
    async readImage(ref: typeof portrait) { reads++; return { ref, data: png.data } },
    async saveImage() { return attachment } },
    antonovCodex: { async generate(prompt: string, _signal: AbortSignal, options: { inputs: { ref: typeof portrait }[] }) {
      prompts.push(prompt)
      assert.deepEqual(options.inputs.map(({ ref }) => ref), [portrait, reference, read, attachment, ptc])
      return { images: [png] }
    } },
  })
  const exec = { signal, agent: { session: { id: 'active-chat' } } }
  const imageIds = [portrait, reference, read, attachment, ptc].map(ref => ref.attachmentId)
  await tool.execute({ type: 'edit', prompt: 'Recolor the first image', image_ids: imageIds }, exec)
  await tool.execute({ type: 'generation', prompt: 'Design a poster', image_ids: imageIds }, exec)
  assert.deepEqual(prompts, [
    'Recolor the first image',
    'Create a new image using the supplied images as references.\n\nDesign a poster',
  ])
  for (const foreign of [ignored.attachmentId, id('f')]) {
    await assert.rejects(tool.execute({ type: 'edit', prompt: 'edit', image_ids: [portrait.attachmentId, foreign] }, exec), /not found in this chat/)
  }
  assert.equal(reads, 10)
})

test('returns the actual count, dimensions and reported quality with warnings for requested mismatches', async () => {
  const tool = imageTool({ antonovCodex: { async generate() {
    return { images: [png], quality: 'low', background: 'opaque' }
  } } })
  const args = { type: 'generation', prompt: 'draw', n: 4, size: '16x16', quality: 'high', background: 'transparent' }
  const result = await tool.execute(args, { signal })
  assert.equal(result.actual.n, 1)
  assert.equal(result.actual.quality, 'low')
  for (const [name, actual] of [['Count', '1'], ['Size', '1x1'], ['Quality', 'low'], ['Background', 'opaque']]) {
    assert.ok(result.warnings.some(warning => warning.includes(name) && warning.includes(actual)), name)
  }
  const unknown = await imageTool().execute({ type: 'generation', prompt: 'draw', quality: 'medium' }, { signal })
  assert.match(unknown.warnings.join(' '), /Quality.*not reported/)
  assert.equal(result.warnings[0], 'Count: requested 4; received 1.')
  assert.deepEqual(tool.output.presentationMeta(args, result), { actual: result.actual, warnings: result.warnings })
  assert.doesNotMatch(JSON.stringify(tool.output.render(args, result)), /Codex returned|Codex image warning|Count: requested/)
})

test('oversized and cancelled PNG outputs never become attachments', async () => {
  const controller = new AbortController()
  const attachments = { imageLimits: { maxImageBytes: 1 }, saveImage() { assert.fail('unexpected storage') } }
  await assert.rejects(imageTool({ attachments }).execute({ type: 'generation', prompt: 'draw' }, { signal }), /attachment limits/)
  const cancelled = imageTool({ attachments, antonovCodex: { async generate() {
    controller.abort()
    return { images: [png] }
  } } })
  await assert.rejects(cancelled.execute({ type: 'generation', prompt: 'draw' }, { signal: controller.signal }), { name: 'AbortError' })
})

test('revoking OAuth while saving attachments aborts further publication', async () => {
  const scope = new AbortController()
  let writes = 0
  const tool = imageTool({
    antonovCodex: { async generate() { return { images: [png, png], signal: scope.signal } } },
    attachments: { imageLimits: { maxImageBytes: 1024 }, async saveImage() {
      writes++
      scope.abort()
      return attachment
    } },
  })
  await assert.rejects(tool.execute({ type: 'generation', prompt: 'draw' }, { signal }), { name: 'AbortError' })
  assert.equal(writes, 1)
})

test('stores every PNG and the original GIF and preserves chat results after workspace denial', async () => {
  const gif = { ...png, format: 'gif', frameDelays: [200, 200], data: Buffer.from('gif bytes') }
  const services = {
    sandboxPolicy: { resolve() { return { mode: 'workspace-write', workspaceRoot: '/test/workspace' } } },
    sandbox: { async confine() { throw new Error('Workspace is not writable') } },
    subprocess: { spawn() { assert.fail('must not spawn after sandbox denial') } },
  }
  const gifAttachment = { attachmentId: id('b'), name: 'codex-image.gif', bytes: gif.data.length }
  const tool = imageTool({
    get(service: keyof typeof services) { return services[service] },
    attachments: { imageLimits: { maxImageBytes: 1024, maxImagesPerMessage: 1 },
      async saveImages() { assert.fail('output must not use input batch limits') },
      async saveImage() { return attachment },
      async saveFile(input: object) {
        assert.deepEqual(input, { data: gif.data, name: 'codex-image.gif' })
        return gifAttachment
      } },
    antonovCodex: { async generate() { return { images: [png, png, gif] } } },
  })
  const args = { type: 'generation', prompt: 'test prompt' }
  const result = await tool.execute(args, { signal, agent: { session: { id: 'fixture', header: { cwd: '/test/workspace' } } } })
  assert.equal(result.actual.n, 3)
  assert.ok(result.images.every(image => image.workspaceWarning === 'failed'))
  const content = tool.output.render(args, result)
  assert.equal(content.filter(item => (item as { type: string }).type === 'image').length, 2)
  assert.ok(content.some(item => (item as { type: string }).type === 'file' &&
    (item as { attachment?: object }).attachment?.['name' as keyof object] === 'codex-image.gif'))
})

test('a Codex PNG survives normalization to a different Harness preview format', async () => {
  const tool = imageTool({
    attachments: { imageLimits: { maxImageBytes: 1024 }, async saveImage() {
      return { ...attachment, mediaType: 'image/webp' }
    } },
  })
  const args = { type: 'generation', prompt: 'draw' }
  const result = await tool.execute(args, { signal })
  assert.equal((result.images[0] as { format?: string }).format, 'png')
  assert.deepEqual(tool.output.render(args, result)[0], {
    type: 'image', attachment: { ...attachment, mediaType: 'image/webp', name: 'codex-image.webp' },
  })
})

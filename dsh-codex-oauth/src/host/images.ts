import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-fs'
import type {} from '@deepseek-ai/dsh-session-query'
import type {} from '@deepseek-ai/dsh-tool-present/types'
import { defineTool, type ToolExecution } from '@deepseek-ai/dsh-tools'
import { imageExtensions, isPreviewMediaType, toolName } from '../shared/contract.ts'
import { editImageTypes, imageModel, maxEditImageBytes, maxImageInputBytes, maxImageInputs, type ImageOptions } from './backend.ts'
import { installImageSkill } from './image-skill.ts'
import { parseImageSkill } from './image-skill-content.ts'
import { readFileSync } from 'node:fs'
import { findImageInputs, imageIdPattern } from './image-source.ts'
import type {} from './index.ts'
import { saveWorkspaceImage } from './workspace-image.ts'
import { describeImageResult, imageResultSchema, renderImageResult, type StoredImageResult } from './image-output.ts'

export const name = 'codex-oauth-images'
export const inject = ['antonovCodex', 'tools', 'attachments']
declare const __CODEX_IMAGE_SKILL__: string
const bundledImageSkill = typeof __CODEX_IMAGE_SKILL__ === 'string'
  ? __CODEX_IMAGE_SKILL__
  : readFileSync(new URL('../../skills/codex-images/SKILL.md', import.meta.url), 'utf8')
const skillText = z.string().max(65_536)
const skillForm = skillText.default(bundledImageSkill).volatile()
const validatedSkill = z.transform(skillText, markdown => {
  parseImageSkill(markdown)
  return markdown
}, true).default(bundledImageSkill).volatile()
// Harness projects each volatile field separately. The browser only needs the
// string schema, while the Host validates YAML before persisting a change.
validatedSkill.toJSON = () => skillForm.toJSON()
export const Config = z.object({ skillMarkdown: validatedSkill })

async function readImageInputs(ctx: Context, exec: ToolExecution, selectors: readonly string[]) {
  if (selectors.length === 0) return []
  const session = exec.agent?.session
  const history = ctx.get('sessionQuery')
  if (!session || !history) throw new Error('Image inputs require the current chat history.')
  const limits = ctx.attachments.imageLimits
  if (selectors.length > Math.min(maxImageInputs, limits.maxImagesPerMessage)) throw new Error('Too many image inputs.')
  using observation = await history.observeSession(session.id, { signal: exec.signal, projectionMode: 'none' })
  const refs = findImageInputs(observation.events, selectors)
  let bytesTotal = 0
  for (const ref of refs) {
    if (!editImageTypes.includes(ref.mediaType) || !limits.mediaTypes.includes(ref.mediaType) ||
      ref.bytes > Math.min(maxEditImageBytes, limits.maxImageBytes) ||
      Math.max(ref.width, ref.height) > limits.maxImageDimension || ref.width * ref.height > limits.maxImagePixels) {
      throw new Error('An input image exceeds the supported type or size limits.')
    }
    bytesTotal += ref.bytes
  }
  if (bytesTotal > Math.min(maxImageInputBytes, limits.maxMessageImageBytes)) throw new Error('Image inputs exceed the combined byte limit.')
  return Promise.all(refs.map(ref => ctx.attachments.readImage(ref, exec.signal)))
}

const parameters = {
  type: { type: 'string', enum: ['generation', 'edit'], required: true,
    description: 'Use generation for a new image, optionally with references, or edit to change an existing image.' },
  prompt: { type: 'string', required: true, description: 'Describe the desired image and the roles of any inputs, in order.' },
  image_ids: { type: 'array', items: { type: 'string' },
    description: 'Up to five distinct full Harness attachment IDs (sha256: followed by 64 lowercase hex digits). For edit, pass the source first, followed by any references.' },
  size: { type: 'string', description: 'Requested size such as 1536x1024, or auto.' },
  quality: { type: 'string', enum: ['auto', 'low', 'medium', 'high'], description: 'Requested image quality.' },
  background: { type: 'string', enum: ['auto', 'opaque', 'transparent'], description: 'Requested background transparency.' },
  n: { type: 'integer', description: 'Requested number of outputs. Default: 1.' },
  output: { oneOf: [
    { type: 'object', additionalProperties: false, properties: {
      format: { type: 'string', const: 'png', required: true, description: 'Static PNG image.' },
    } },
    { type: 'object', additionalProperties: false, properties: {
      format: { type: 'string', const: 'gif', required: true, description: 'Animated GIF image.' },
      frame_count: { type: 'integer', description: '2 to 16 frames. Server default: 9.' },
      frame_duration_ms: { type: 'integer', description: '20 to 2000 milliseconds. Server default: 200.' },
    } },
  ], description: 'PNG by default. Animated GIF requires support on the Codex account.' },
  model: { type: 'string', enum: [imageModel], description: 'Image model. Default: gpt-image-2.' },
} as const

function validateOptions(imageIds: readonly string[], options: ImageOptions) {
  if (imageIds.some(id => !imageIdPattern.test(id))) {
    throw new Error('Each image ID must be sha256: followed by 64 lowercase hex digits.')
  }
  if (imageIds.length > maxImageInputs) throw new Error('Codex accepts up to five input images')
  if (new Set(imageIds).size !== imageIds.length) throw new Error('Use each input image only once.')
  if (options.size !== undefined && !/^(auto|[1-9][0-9]*x[1-9][0-9]*)$(?![\s\S])/.test(options.size)) {
    throw new Error('Image size must be auto or positive WIDTHxHEIGHT.')
  }
  if (options.n !== undefined && (!Number.isSafeInteger(options.n) || options.n < 1)) {
    throw new Error('Image count n must be a positive integer.')
  }
  if (options.model !== undefined && options.model !== imageModel) throw new Error('Unsupported image model.')
  if (options.output?.format === 'gif') {
    const { frame_count, frame_duration_ms } = options.output
    if (frame_count !== undefined && (!Number.isInteger(frame_count) || frame_count < 2 || frame_count > 16)) {
      throw new Error('GIF frame_count must be an integer from 2 to 16.')
    }
    if (frame_duration_ms !== undefined && (!Number.isInteger(frame_duration_ms) || frame_duration_ms < 20 || frame_duration_ms > 2000)) {
      throw new Error('GIF frame_duration_ms must be an integer from 20 to 2000.')
    }
  }
}

export function apply(ctx: Context, config = Config()) {
  const deliveries = new WeakMap<ToolExecution, { turn: number; files: { path: string }[] }>()
  const imageTool = defineTool({
    name: toolName,
    description: 'Generate or edit images using Codex. Pass full attachment IDs in image_ids in order. '
      + 'Use the prompt to say which image to change and what each reference is for. Harness displays the results.',
    parameters,
    output: {
      schema: imageResultSchema,
      render: (_args, result) => renderImageResult(result),
      presentationMeta: (_args, { actual, warnings }) => ({ actual, warnings }),
    },
    timeoutMs: 120_000,
    async execute(args, exec) {
      if (Object.keys(args).some(key => !Object.hasOwn(parameters, key))) throw new Error('Unknown image tool argument.')
      const { type, prompt, image_ids = [], ...options } = args
      if (type === 'edit' && image_ids.length === 0) throw new Error('Image edit requires a source in image_ids.')
      const text = prompt.trim()
      if (!text || text.length > 8000) throw new Error('Image prompt must contain 1–8000 characters')
      validateOptions(image_ids, options)
      exec.signal.throwIfAborted()
      const inputs = await readImageInputs(ctx, exec, image_ids)
      exec.signal.throwIfAborted()
      // Codex accepts input images on its edits endpoint, including references for a new image.
      const requestPrompt = type === 'generation' && inputs.length > 0
        ? 'Create a new image using the supplied images as references.\n\n' + text
        : text
      const result = await ctx.antonovCodex.generate(requestPrompt, exec.signal, { ...options, inputs })
      const signal = result.signal ?? exec.signal
      signal.throwIfAborted()
      if (result.images.some(image => image.data.length > ctx.attachments.imageLimits.maxImageBytes)) {
        throw new Error('Generated image exceeds Harness attachment limits')
      }
      const images: StoredImageResult[] = []
      for (const image of result.images) {
        signal.throwIfAborted()
        const { format, width, height, transparent, data } = image
        if (format === 'gif') {
          const attachment = await ctx.attachments.saveFile({ data, name: 'codex-image.gif' })
          images.push({ format, width, height, transparent, attachment, frameDelays: image.frameDelays ?? [] })
        } else {
          const saved = await ctx.attachments.saveImage({ data, mediaType: 'image/png', name: 'codex-image.png' })
          const { mediaType } = saved
          if (!isPreviewMediaType(mediaType)) throw new Error('Harness could not store the generated PNG')
          const attachment = { attachmentId: saved.attachmentId, bytes: saved.bytes, width: saved.width,
            height: saved.height, mediaType, name: 'codex-image.' + imageExtensions[mediaType] }
          images.push({ format, width, height, transparent, attachment })
        }
      }
      for (const [index, image] of images.entries()) {
        signal.throwIfAborted()
        Object.assign(image, await saveWorkspaceImage(ctx, exec, result.images[index].data, image.format, signal))
      }
      signal.throwIfAborted()
      const session = exec.agent?.session
      const boundary = session && ctx.get('agents')?.turnBoundaryOf(session)
      const fs = ctx.get('fs')
      if (session?.header?.cwd && fs && boundary && boundary.openTurnStartSeq !== null) {
        const fileOptions = { cwd: session.header.cwd, signal }
        const files: { path: string }[] = []
        for (const { workspaceFile } of images) {
          if (!workspaceFile) continue
          try {
            const entry = await fs.lstat(workspaceFile, fileOptions, signal)
            if (entry?.type !== 'file') continue
            const root = await fs.resolve(session.header.cwd, { signal })
            const target = await fs.resolve(workspaceFile, fileOptions)
            if (fs.contains(root, target)) files.push({ path: fs.processPath(target) })
          } catch { signal.throwIfAborted() }
        }
        if (files.length) deliveries.set(exec, { turn: boundary.lastTurn, files })
      }
      return { images, ...describeImageResult(result, options) }
    },
  })
  ctx.tools.register(imageTool)
  ctx.inject(['settings'], scope => { scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber)) })
  ctx.inject(['skills'], scope => installImageSkill(scope, imageTool, () => config.skillMarkdown.get()))
  ctx.on('tools/result', (exec, result) => {
    const delivery = deliveries.get(exec)
    deliveries.delete(exec)
    if (delivery && !result.isError && exec.agent) {
      exec.agent.session.append('deliverables/presented', {
        turn: delivery.turn, callId: exec.callId, files: delivery.files,
      })
    }
  })
}

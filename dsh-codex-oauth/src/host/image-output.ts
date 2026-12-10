import { AttachmentId } from '@deepseek-ai/dsh-attachment'
import type { FileAttachmentRef, ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import type { ImageOptions, ImageResult } from './backend.ts'
import type { saveWorkspaceImage } from './workspace-image.ts'
import { savedImagePrefix } from '../shared/contract.ts'

const requiredString = { type: 'string', required: true } as const
const requiredInteger = { type: 'integer', required: true } as const
const fileAttachmentProperties = { attachmentId: requiredString, bytes: requiredInteger, name: requiredString } as const
const imageProperties = {
  width: requiredInteger,
  height: requiredInteger,
  transparent: { type: 'boolean', required: true },
  workspaceFile: { type: 'string' },
  workspaceWarning: { type: 'string', enum: ['read-only', 'unavailable', 'failed'] },
} as const
export const imageResultSchema = {
  type: 'object', additionalProperties: false, properties: {
    images: { type: 'array', required: true, items: { oneOf: [
      { type: 'object', additionalProperties: false, properties: {
        ...imageProperties, format: { type: 'string', const: 'png', required: true },
        attachment: { type: 'object', required: true, additionalProperties: false, properties: {
          ...fileAttachmentProperties, width: requiredInteger, height: requiredInteger,
          mediaType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp'], required: true },
        } },
      } },
      { type: 'object', additionalProperties: false, properties: {
        ...imageProperties, format: { type: 'string', const: 'gif', required: true },
        attachment: { type: 'object', required: true, additionalProperties: false, properties: fileAttachmentProperties },
        frameDelays: { type: 'array', required: true, items: { type: 'integer' } },
      } },
    ] } },
    actual: { type: 'object', required: true, additionalProperties: false, properties: {
      n: requiredInteger, quality: { type: 'string' }, background: { type: 'string' }, model: { type: 'string' },
    } },
    warnings: { type: 'array', required: true, items: { type: 'string' } },
  },
} as const

export type StoredImageResult = Awaited<ReturnType<typeof saveWorkspaceImage>> & {
  width: number
  height: number
  transparent: boolean
} & (
  { format: 'png'; attachment: SerializedAttachment<Pick<ImageAttachmentRef, 'attachmentId' | 'bytes' | 'width' | 'height'>> & { mediaType: Exclude<ImageAttachmentRef['mediaType'], 'image/gif'>; name: string } } |
  { format: 'gif'; attachment: SerializedAttachment<FileAttachmentRef>; frameDelays: number[] }
)
type SerializedAttachment<T> = Omit<T, 'attachmentId'> & { attachmentId: string }

type Actual = { n: number; quality?: string; background?: string; model?: string }

export function describeImageResult(result: ImageResult, options: ImageOptions) {
  const { images, quality, background, model } = result
  const actual: Actual = { n: images.length, ...(quality && { quality }), ...(background && { background }), ...(model && { model }) }
  const warnings: string[] = []
  function compare(label: string, requested: string | number | undefined, observed: string | number | undefined) {
    if (requested === undefined || requested === 'auto' || requested === observed) return
    warnings.push(`${label}: requested ${requested}; ${observed === undefined ? 'not reported by Codex' : `received ${observed}`}.`)
  }
  compare('Count', options.n ?? 1, images.length)
  compare('Size', options.size, [...new Set(images.map(image => `${image.width}x${image.height}`))].join(', '))
  compare('Quality', options.quality, quality)
  compare('Background', options.background, [...new Set(images.map(image => image.transparent ? 'transparent' : 'opaque'))].join(', '))
  compare('Model', options.model, model)
  compare('Format', options.output?.format ?? 'png', [...new Set(images.map(image => image.format))].join(', '))
  if (options.output?.format === 'gif') {
    const frames = images.flatMap(image => image.frameDelays ? [image.frameDelays.length] : [])
    const delays = images.flatMap(image => image.frameDelays ?? [])
    compare('GIF frame count', options.output.frame_count?.toString(), frames.length ? [...new Set(frames)].join(', ') : undefined)
    compare('GIF frame duration (ms)', options.output.frame_duration_ms?.toString(), delays.length ? [...new Set(delays)].join(', ') : undefined)
  }
  return { actual, warnings }
}

export function renderImageResult(result: { images: readonly StoredImageResult[] }): ContentBlock[] {
  const content: ContentBlock[] = []
  for (const image of result.images) {
    if (image.format === 'png') {
      content.push({ type: 'image', attachment: { ...image.attachment, attachmentId: AttachmentId(image.attachment.attachmentId) } })
    } else {
      content.push({ type: 'file', attachment: { ...image.attachment, attachmentId: AttachmentId(image.attachment.attachmentId) } })
    }
    if (image.workspaceFile) content.push({ type: 'text', text: savedImagePrefix + image.workspaceFile })
    if (image.workspaceWarning) content.push({ type: 'text', text: `Workspace copy unavailable: ${image.workspaceWarning}` })
    content.push({ type: 'text', text: `${image.format.toUpperCase()} ${image.width}x${image.height}, ${image.transparent ? 'transparent' : 'opaque'}, ID ${image.attachment.attachmentId}` +
      (image.format === 'gif' ? `, frames: ${image.frameDelays.length}, frame durations: ${image.frameDelays.join(', ')} ms` : '') })
  }
  return content
}

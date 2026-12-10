import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import type { SessionObservation } from '@deepseek-ai/dsh-session-query'
import { imageToolNames, toolName } from '../shared/contract.ts'

export const imageIdPattern = /^sha256:[0-9a-f]{64}$(?![\s\S])/

// PTC augments the session event map when the optional executor is installed.
type PtcResult = { type: 'tool/ptc-dispatch'; data: { name: string; isError: boolean; content: readonly ContentBlock[] } }

function* imageContent(events: SessionObservation['events'], toolNames: readonly string[], userImages = false) {
  const toolCalls = new Set<string>()
  const recorded: readonly (SessionObservation['events'][number] | PtcResult)[] = events
  for (const event of recorded) {
    if (event.type === 'tool/call' && toolNames.includes(event.data.name)) toolCalls.add(event.data.callId)
    let content: readonly ContentBlock[] | undefined
    if (event.type === 'user/message' && userImages && ['user', 'retry'].includes(event.data.source.kind)) {
      content = event.data.content
    } else if (event.type === 'tool/result' && !event.data.message.isError && toolCalls.has(event.data.message.source.callId)) {
      content = event.data.message.content
    } else if (event.type === 'tool/ptc-dispatch' && !event.data.isError && toolNames.includes(event.data.name)) {
      content = event.data.content
    }
    if (content) yield* content
  }
}

export function findImageInputs(events: SessionObservation['events'], imageIds: readonly string[]): ImageAttachmentRef[] {
  const requested = new Set(imageIds)
  const matches = new Map<string, ImageAttachmentRef>()
  for (const block of imageContent(events, [...imageToolNames, 'read_image'], true)) {
    if (block.type === 'image' && requested.has(block.attachment.attachmentId)) {
      matches.set(block.attachment.attachmentId, block.attachment)
    }
  }
  return imageIds.map(id => {
    const ref = matches.get(id)
    if (!ref) throw new Error(`Image ${id} was not found in this chat.`)
    return ref
  })
}

export function findGeneratedGif(events: SessionObservation['events'], id: string) {
  for (const block of imageContent(events, [toolName])) {
    if (block.type === 'file' && block.attachment.attachmentId === id && block.attachment.name === 'codex-image.gif') {
      return block.attachment
    }
  }
}

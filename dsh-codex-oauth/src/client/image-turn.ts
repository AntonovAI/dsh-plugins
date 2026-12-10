import { imageToolNames } from '../shared/contract.ts'

export const imageTurnKind = 'codex-oauth-image-turn'

interface ImageEvent {
  type: string
  seq: number
  data: { turn: number; name?: string }
}
interface ImageTurn {
  anchor: number
  open: boolean
}
interface Match {
  event: ImageEvent
  location: { kind: string; turn?: { turn: number } }
}
interface TurnContext {
  key: string
  id: string
  start?: Match
  state?: ImageTurn
}

function startMatch(event: ImageEvent) {
  // rc.5 projects PTC children under the enclosing run_code call.
  return event.data.name && (event.data.name === 'run_code' || imageToolNames.includes(event.data.name))
    ? { id: String(event.data.turn), role: 'start' } : null
}

export const imageTurnDefinition = {
  kind: imageTurnKind,
  target: 'chat',
  match: {
    'tool/call': startMatch,
    'turn/end': (event: ImageEvent) => ({ id: String(event.data.turn), role: 'update' }),
  },
  start: (_context: TurnContext, { event }: Match): ImageTurn => ({ anchor: event.seq, open: true }),
  update: (context: TurnContext, { event }: Match): ImageTurn | undefined =>
    context.state && (event.type === 'turn/end' ? { ...context.state, open: false } : context.state),
  publication: () => 'immediate',
  buildLocationData: (context: TurnContext, scope: string) => scope === 'turn' && context.state
    ? { kind: 'turn', turn: Number(context.id), key: imageTurnKind, value: context.state } : null,
  buildViewNode: (context: TurnContext) => context.state && context.start ? {
    key: context.key,
    kind: imageTurnKind,
    id: context.id,
    target: 'chat',
    anchorSeq: context.state.anchor + 0.5,
    location: context.start.location,
    visibility: 'visible',
    groupTree: 'turn',
    data: context.state,
  } : null,
}

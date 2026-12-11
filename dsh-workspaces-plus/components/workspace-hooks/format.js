export const TURN_COMPLETED = 'turn-completed';
export const TURN_FAILED = 'turn-failed';
export const FILE_TOOL_SUCCEEDED = 'file-tool-succeeded';
export const OBSERVED_EVENTS = Object.freeze([
  'session/created', 'agent/inbox/inserted', 'turn/start', 'turn/end',
  'agent/assistant-stream', 'assistant/message', 'tools/result', 'subagent/start', 'subagent/end',
  'agent/pre-step', 'tools/pre-execute', 'tools/execute', 'tools/post-execute', 'agent/turn-stopping',
]);
export const EVENTS = Object.freeze([TURN_COMPLETED, TURN_FAILED, FILE_TOOL_SUCCEEDED, ...OBSERVED_EVENTS]);
export const MAX_SCRIPT_BYTES = 256 * 1024;
export const MAX_SCRIPTS = 32;

export const statuses = new Map([
  ['invalid-request', 400], ['access-denied', 403], ['workspace-not-found', 404], ['script-not-found', 404],
  ['directory-changed', 409], ['hooks-conflict', 409], ['script-exists', 409], ['script-too-large', 413],
  ['invalid-config', 422], ['invalid-encoding', 422], ['too-many-scripts', 422],
  ['unsupported-file', 422], ['directory-unavailable', 422], ['busy', 503], ['unavailable', 503],
]);

export class HooksIssue extends Error {
  constructor(code, status = statuses.get(code)) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export const isWorkspaceId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 256
  && id.isWellFormed() && !/[\x00-\x1f\x7f]/.test(id);
export const isName = (name) => typeof name === 'string' && name.length > 3 && name.endsWith('.sh')
  && name.isWellFormed() && Buffer.byteLength(name) <= 255 && !name.startsWith('.')
  && !/[\\/\x00-\x1f\x7f\ufffd<>:"|?*]/.test(name);
export const isRevision = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const isHookEvent = (value) => EVENTS.includes(value);
export const isEvent = (value) => value === null || isHookEvent(value);

export function exactKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function validEdit(data, bind) {
  return isName(data?.name) && isRevision(data.revision) && isRevision(data.scriptRevision)
    && (!bind || isEvent(data.event));
}

import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-sandbox'
import type {} from '@deepseek-ai/dsh-sandbox-policy'
import type {} from '@deepseek-ai/dsh-subprocess'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'

// The filesystem service in rc.5 only mutates text. Publish bytes inside the
// session sandbox with a create-only link, once the staging file is complete.
const publishImage = `
const fs = require("node:fs")
const path = require("node:path")
const [directory, file] = process.argv.slice(1)
const data = Buffer.from(fs.readFileSync(0, "ascii"), "base64")
for (const segment of directory.split("/")) {
  const expected = path.join(process.cwd(), segment)
  try { fs.mkdirSync(segment) }
  catch (error) { if (error.code !== "EEXIST") throw error }
  if (!fs.lstatSync(segment).isDirectory()) throw new Error("Image folder is not a directory")
  process.chdir(segment)
  if (process.cwd() !== expected) throw new Error("Image folder changed during publication")
}
const stage = fs.mkdtempSync(".codex-image-")
const pending = path.join(stage, "pending")
try {
  fs.writeFileSync(pending, data, { flag: "wx", mode: 0o600 })
  fs.linkSync(pending, file)
} finally {
  fs.rmSync(stage, { recursive: true, force: true })
}
`

const imageDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Minsk', year: 'numeric', month: '2-digit', day: '2-digit' })

export function workspaceImageDirectory(now: Date) {
  return 'generated-images/' + imageDate.format(now)
}

export async function saveWorkspaceImage(ctx: Context, exec: ToolExecution, data: Buffer, format: 'png' | 'gif', operationSignal = exec.signal): Promise<{
  workspaceFile?: string
  workspaceWarning?: 'read-only' | 'unavailable' | 'failed'
}> {
  const session = exec.agent?.session
  const sandbox = ctx.get('sandbox')
  const policy = ctx.get('sandboxPolicy')
  const subprocess = ctx.get('subprocess')
  if (!session?.header?.cwd || !sandbox || !policy || !subprocess) return { workspaceWarning: 'unavailable' }
  try {
    const standing = policy.resolve({ session })
    if (standing.mode === 'read-only') return { workspaceWarning: 'read-only' }
    const cwd = standing.workspaceRoot
    const directory = workspaceImageDirectory(new Date())
    const filename = `codex-image-${randomUUID()}.${format}`
    const workspaceFile = directory + '/' + filename
    const signal = AbortSignal.any([operationSignal, AbortSignal.timeout(8_000)])
    const { argv } = await sandbox.confine([process.execPath, '-e', publishImage, directory, filename],
      { mode: 'workspace-write', workspaceRoot: cwd }, signal)
    signal.throwIfAborted()
    const { done } = subprocess.spawn({
      argv, cwd, signal, graceMs: 500, env: { NODE_OPTIONS: undefined },
      stdio: { stdin: { data: data.toString('base64') }, stdout: { maxBytes: 1024 }, stderr: { maxBytes: 1024 } },
    })
    return (await done).exitCode === 0 ? { workspaceFile } : { workspaceWarning: 'failed' }
  } catch {
    operationSignal.throwIfAborted()
    return { workspaceWarning: 'failed' }
  }
}

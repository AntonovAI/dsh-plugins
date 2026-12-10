import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, readdir, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import { saveWorkspaceImage, workspaceImageDirectory } from '../src/host/workspace-image.ts'

function publisher(root: string, mode = 'workspace-write') {
  const services = {
    sandboxPolicy: { resolve: () => ({ mode, workspaceRoot: root }) },
    sandbox: { confine: async (argv: string[]) => ({ argv }) },
    subprocess: { spawn({ argv, cwd, signal, stdio }: { argv: string[]; cwd: string; signal: AbortSignal; stdio: { stdin: { data: string } } }) {
      const child = spawn(argv[0], argv.slice(1), { cwd, signal, stdio: ['pipe', 'ignore', 'ignore'] })
      child.stdin.end(stdio.stdin.data)
      return { done: once(child, 'exit').then(([exitCode]) => ({ exitCode })) }
    } },
  }
  const ctx = { get: (key: keyof typeof services) => services[key] } as unknown as Context
  const exec = { signal: new AbortController().signal, agent: { session: { header: { cwd: root } } } } as unknown as ToolExecution
  return (data: Buffer, format: 'png' | 'gif' = 'png') => saveWorkspaceImage(ctx, exec, data, format)
}

test('workspace copies publish concurrently in a dated directory and preserve bytes', async t => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-codex-png-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const data = Buffer.from('synthetic PNG storage bytes')
  const publish = publisher(root)
  const files = await Promise.all([publish(data), publish(data, 'gif')])
  const directory = workspaceImageDirectory(new Date())
  assert.notEqual(files[0].workspaceFile, files[1].workspaceFile)
  assert.match(files[1].workspaceFile ?? '', /\.gif$/)
  for (const { workspaceFile } of files) {
    assert.ok(workspaceFile?.startsWith(directory + '/'))
    assert.deepEqual(await readFile(join(root, workspaceFile!)), data)
  }
  assert.equal((await readdir(join(root, directory))).length, 2)
})

test('workspace copies decline read-only mode and never follow a linked generated-images folder', async t => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-codex-png-'))
  const other = await mkdtemp(join(tmpdir(), 'dsh-codex-png-'))
  t.after(() => Promise.all([root, other].map(dir => rm(dir, { recursive: true, force: true }))))
  assert.deepEqual(await publisher(root, 'read-only')(Buffer.alloc(1)), { workspaceWarning: 'read-only' })
  assert.deepEqual(await readdir(root), [])
  await symlink(other, join(root, 'generated-images'), 'dir')
  assert.deepEqual(await publisher(root)(Buffer.alloc(1)), { workspaceWarning: 'failed' })
  assert.deepEqual(await readdir(other), [])
})

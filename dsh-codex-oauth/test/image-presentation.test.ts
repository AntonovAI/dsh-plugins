import assert from 'node:assert/strict'
import test from 'node:test'
import { markdownImageUrls, workspaceImagePreview, workspaceImagesIn } from '../src/client/image-presentation.ts'
import { savedImagePath, savedImagePrefix } from '../src/shared/contract.ts'
import { workspaceImageDirectory } from '../src/host/workspace-image.ts'

const filename = 'codex-image-b118d4b9-686e-46ea-b499-963de6bacbbe.png'

test('dated workspace paths use the Minsk calendar and match only the intended PNG', () => {
  assert.equal(workspaceImageDirectory(new Date('2026-11-24T20:59:59Z')), 'generated-images/2026-11-24')
  assert.equal(workspaceImageDirectory(new Date('2026-11-24T21:00:00Z')), 'generated-images/2026-11-25')
  const relative = 'generated-images/2026-11-25/' + filename
  assert.equal(workspaceImagePreview([relative], '/work', relative), '/work/' + relative)
  assert.equal(workspaceImagePreview([filename], '/work', relative), undefined)
})

test('a Markdown image replaces only the preview for the same saved PNG', () => {
  const saved = savedImagePath([{ type: 'text', text: 'Saved in workspace root: ' + filename }])
  const urls = markdownImageUrls(`![PNG](<./${filename}>)\n\n![Remote](https://example.invalid/${filename})`)
  assert.equal(workspaceImagePreview(urls, '/my workspace', saved), '/my workspace/' + filename)
  assert.equal(workspaceImagePreview(urls.slice(1), '/my workspace', saved), undefined)
  assert.equal(workspaceImagePreview(urls, '/my workspace', 'other.png'), undefined)
  assert.equal(savedImagePath([{ type: 'text', text: savedImagePrefix + '../' + filename }]), undefined)
})

test('reference images and absolute paths work, prose, code and other folders do not match', () => {
  const text = `![Preview][png]\n\n[png]: </my%20workspace/${filename}>\n\n\`![Code](${filename})\`\n\n[${filename}](${filename})`
  assert.deepEqual(markdownImageUrls(text), ['/my%20workspace/' + filename])
  assert.equal(workspaceImagePreview(markdownImageUrls(text), '/my workspace', filename), '/my workspace/' + filename)
  assert.equal(workspaceImagePreview(markdownImageUrls(text), '/another workspace', filename), undefined)
})

test('two previews retain their own saved paths and a missing first copy cannot hide the second', () => {
  const other = 'generated-images/2026-11-25/codex-image-c118d4b9-686e-46ea-b499-963de6bacbbe.png'
  const image = { type: 'image', attachment: { attachmentId: 'first' } }
  const second = { type: 'image', attachment: { attachmentId: 'second' } }
  const path = { type: 'text', text: savedImagePrefix + other }
  assert.deepEqual(workspaceImagesIn([image, { type: 'text', text: 'Workspace copy unavailable: failed' }, second, path]),
    [{ item: image, path: undefined }, { item: second, path: other }])
  assert.deepEqual(workspaceImagesIn([image, { type: 'text', text: 'Saved in workspace root: ' + filename }, second, path]),
    [{ item: image, path: filename }, { item: second, path: other }])
})

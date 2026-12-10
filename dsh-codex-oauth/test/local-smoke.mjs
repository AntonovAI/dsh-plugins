import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import releaseTest, { verifyInstalled } from './release-test.mjs'
import { apiPath as endpoint, fastPath, modelsPath, packageName, quotaPath, route, searchComponent, searchToolName, toolName } from '../src/shared/contract.ts'
import { fixtureGif, fixturePng, fixturePngWithMetadata } from './fixture-png.mjs'

const [mode, directory] = process.argv.slice(2)
const recall = mode === 'fixture-context'
const skill = mode === 'fixture-skill'
const imageOptions = mode === 'fixture-image-options'
const controls = mode === 'fixture-controls'
const search = mode === 'fixture-search'
const fixture = search || recall || skill || controls || imageOptions || ['fixture', 'fixture-read-only', 'fixture-prepare'].includes(mode)
assert.ok(directory && (fixture || ['start', 'status', 'verify', 'verify-skill', 'verify-search', 'check-release'].includes(mode)),
  'Use local-smoke.mjs <start|fixture|fixture-read-only|fixture-context|fixture-skill|fixture-image-options|fixture-controls|fixture-prepare|fixture-search|status|verify|verify-skill|verify-search|check-release> <stage-directory>')
const stage = pathToFileURL(resolve(directory) + '/')
const ownerUrl = new URL((await readFile(new URL('owner-url', stage), 'utf8')).trim())
assert.match(ownerUrl.origin, /^http:\/\/127\.0\.0\.1:\d+$/, 'Expected an isolated loopback Harness')
const { origin } = ownerUrl
const owner = await fetch(ownerUrl, { redirect: 'manual' })
const cookie = owner.headers.getSetCookie().find(value => value.startsWith('dsh-auth-'))?.split(';')[0]
assert.ok(cookie, 'No local owner session')

async function request(path, { authenticated = true, headers, ...options } = {}) {
  return fetch(origin + path, { ...options, headers: { ...(authenticated && { cookie }), ...headers },
    redirect: 'error', signal: AbortSignal.timeout(15_000) })
}

async function rpc(method, args = {}) {
  const rpcId = randomUUID()
  const res = await request('/api/' + method, { method: 'POST', headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args } }) })
  assert.equal(res.status, 200, method + ' HTTP')
  const frame = await res.json()
  assert.ok(frame.rpcId === rpcId && frame.result?.ok === true, method + ' RPC ' +
    (frame.result?.error?.code ?? '') + (method === 'workspace/create' ? ' ' + frame.result?.error?.message : ''))
  return frame.result.value
}
const stat = async () => (await request(endpoint)).json()
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

async function promptSession(sessionId, text, extra = []) {
  await rpc('session/prompt', {
    request: { requestId: randomUUID(), sessionId, mode: 'queue', content: [{ type: 'text', text }, ...extra] },
  })
}

async function eventsOf(sessionId) {
  const history = await rpc('session/events', { request: { address: { kind: 'session', sessionId } } })
  return history.records.filter(row => row.type === 'event').map(row => row.event)
}

async function completeTurn(sessionId, number) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const events = await eventsOf(sessionId)
    const end = events.findIndex(event => event.type === 'turn/end' && event.data.turn === number)
    if (end >= 0) {
      assert.notEqual(events[end].data.reason.kind, 'error', `Turn ${number} failed`)
      return events.slice(0, end + 1)
    }
    await wait(1000)
  }
  assert.fail(`Turn ${number} did not finish`)
}

const nasaCitation = /\[NASA\]\(<https:\/\/www\.nasa\.gov\/news-release\/liftoff-nasas-europa-clipper-sails-toward-ocean-moon-of-jupiter\/>\)/

function assistantText(events) {
  return events.filter(event => event.type === 'assistant/message')
    .flatMap(event => event.data.message.content.filter(part => part.type === 'text').map(part => part.text)).join('\n')
}

async function verifySearch(sessionId, workspaceId, model) {
  const { namespaces } = await rpc('settings/describe')
  const form = namespaces.find(entry => entry.ns === searchComponent)
  assert.ok(form?.value.skillMarkdown, 'Search settings are unavailable')
  assert.doesNotMatch(JSON.stringify(form.schema), /"type":"transform"|"callback":/)
  const markdown = form.base.skillMarkdown.trimEnd() + '\n\nLocal fixture instruction.\n'
  const settings = { mode: 'indexed', allowed_domains: ' NASA.gov\nNASA.gov ', blocked_domains: 'images.nasa.gov',
    skillMarkdown: markdown }
  const saved = await rpc('settings/mutate', { ns: form.ns, expectedRevision: form.revision,
    ops: Object.entries(settings).map(([key, value]) => ({ op: 'set', path: [key], value })) })
  assert.equal(saved.value.allowed_domains, 'nasa.gov')
  for (const field of ['execution', 'country', 'city', 'search_context_size']) assert.equal(Object.hasOwn(saved.value, field), false)
  assert.equal(saved.value.skillMarkdown, markdown)
  const second = (await rpc('session/create', { request: { workspaceId } })).sessionId
  await rpc('session/rename', { request: { sessionId: second, title: 'Codex OAuth — второй поиск' } })
  await rpc('session/selectModel', { request: { sessionId: second, provider: route, model, reasoningEffort: 'low' } })
  const sessions = [sessionId, second]
  await Promise.all(sessions.map(id => promptSession(id, 'Fixture search NASA')))
  for (const id of sessions) assert.match(assistantText(await completeTurn(id, 1)), nasaCitation)
  const unfiltered = await rpc('settings/mutate', { ns: form.ns, expectedRevision: saved.revision,
    ops: ['allowed_domains', 'blocked_domains'].map(key => ({ op: 'set', path: [key], value: '' })) })
  await promptSession(sessionId, 'Fixture search standalone')
  const standalone = await completeTurn(sessionId, 2)
  const calls = standalone.filter(event => event.type === 'tool/call' && event.data.turn === 2)
  assert.deepEqual(calls.map(event => event.data.name), ['skill', searchToolName])
  const result = standalone.find(event => event.type === 'tool/result' && event.data.message.source.callId === calls[1].data.callId)
  assert.equal(result?.data.message.isError ?? false, false)
  assert.equal(result?.data.meta?.results?.[0]?.ref_id, 'turn0search0')
  assert.match(assistantText(standalone), /\[NASA\]\(https:\/\/www\.nasa\.gov\/\)/)
  const restored = await rpc('settings/mutate', { ns: form.ns, expectedRevision: unfiltered.revision,
    ops: [{ op: 'unset', path: ['skillMarkdown'] }] })
  assert.equal(restored.value.skillMarkdown, form.base.skillMarkdown)
  const bundles = await rpc('pluginManager/listBundles')
  const row = bundles.find(bundle => bundle.name === packageName)?.rows.find(row => row.rowId === searchComponent)
  assert.ok(row?.entryId)
  await rpc('pluginManager/setPluginEnabled', { id: row.entryId, enabled: false })
  try {
    await promptSession(sessionId, 'Fixture search disabled')
    assert.match(assistantText(await completeTurn(sessionId, 3)), /Обычный ответ\./)
  } finally { await rpc('pluginManager/setPluginEnabled', { id: row.entryId, enabled: true }) }
  await writeFile(new URL('search-sessions.json', stage), JSON.stringify(sessions), { mode: 0o600 })
  console.log(JSON.stringify({ settings: 'saved', parallelSearch: sessions.length, standalone: 'verified', citations: 'saved', disabled: 'ordinary answer' }))
}

async function verifyRecall(sessionId, generated, attachmentId, workspaceFile) {
  await promptSession(sessionId, 'Сгенерируй второй синтетический PNG')
  const second = await completeTurn(sessionId, 2)
  assert.ok(second.some(event => event.type === 'image/offload'
    && event.data.targets.some(target => target.seq === generated.seq)), 'First PNG was not offloaded')
  await promptSession(sessionId, 'Рассмотри самый первый PNG из этого чата.')
  const third = await completeTurn(sessionId, 3)
  const read = third.find(event => event.type === 'tool/call' && event.data.turn === 3 && event.data.name === 'read_image')
  assert.ok(read, 'Model did not call read_image')
  const recovered = third.find(event => event.type === 'tool/result' && event.data.message.source.callId === read.data.callId)
  assert.equal(recovered?.data.message.content.find(block => block.type === 'image')?.attachment.attachmentId,
    attachmentId, 'read_image did not return the original')
  assert.equal(third.filter(event => event.type === 'deliverables/presented').length, 2)
  console.log(JSON.stringify({ offloaded: true, recalled: true, sameAttachment: true, deliveries: 2 }))
  await unlink(resolve(directory, 'workspace', workspaceFile))
  await promptSession(sessionId, 'Отредактируй первый PNG из истории, сделав лодку красной.')
  const fourth = await completeTurn(sessionId, 4)
  const edit = fourth.find(event => event.type === 'tool/call' && event.data.turn === 4 && event.data.name === toolName)
  assert.ok(edit, 'Model did not call the image edit tool')
  assert.deepEqual(JSON.parse(edit.data.arguments).image_ids, [attachmentId])
  const edited = fourth.find(event => event.type === 'tool/result' && event.data.message.source.callId === edit.data.callId)
  assert.equal(!!edited?.data.message.isError, false)
  const result = edited?.data.message.content.find(block => block.type === 'image')?.attachment
  assert.ok(result)
  assert.notEqual(result.attachmentId, attachmentId)
  const editedBytes = await rpc('session/attachment', { request: { sessionId, attachment: result } })
  assert.equal(digest(Buffer.from(editedBytes.data, 'base64')), '9c6aeea45bfee02e275c86da15f90471e32f1afcc47203a493f63a1f6327c1b4')
  const cards = fourth.filter(event => event.type === 'deliverables/presented' && event.data.turn === 4)
  assert.equal(cards.length, 1)
  assert.deepEqual(await readFile(cards[0].data.files[0].path), Buffer.from(editedBytes.data, 'base64'))
  console.log(JSON.stringify({ editedFromHistory: true, workspaceCopyNeeded: false, deliveries: cards.length }))
}

async function verifySkill(sessionId, catalog, model) {
  const listed = async () => (await rpc('skills/list', { request: { sessionId } })).skills.some(row => row.name === 'codex-images')
  const setting = await skillSettings()
  const markdown = setting.value.skillMarkdown.trimEnd() + '\n\nСинтетическая правка инструкции.\n'
  const editSkill = (value, expectedRevision) => rpc('settings/mutate', { ns: setting.ns, expectedRevision,
    ops: [{ op: 'set', path: ['skillMarkdown'], value }],
  })
  await assert.rejects(editSkill('Повреждённый навык', setting.revision), /settings\/rejected/)
  await assert.rejects(editSkill('---\nname: codex-images\ndescription: []\n---\nТекст', setting.revision), /settings\/rejected/)
  assert.equal((await editSkill(markdown, setting.revision)).value.skillMarkdown, markdown)
  await assert.rejects(editSkill(markdown + 'Другой текст', setting.revision), /settings\/conflict/)
  await promptSession(sessionId, 'Нарисуй изолированную чашку на прозрачном фоне.')
  const first = await completeTurn(sessionId, 1)
  assert.ok(await listed(), 'Bundled skill must be visible in the Codex session')
  assert.deepEqual(first.filter(event => event.type === 'tool/call').map(event => event.data.name), ['skill', toolName])
  const generation = first.find(event => event.type === 'tool/call' && event.data.name === toolName)
  const generationArgs = JSON.parse(generation.data.arguments)
  assert.equal(generationArgs.type, 'generation')
  assert.equal(generationArgs.background, 'transparent')
  const uploads = [1, 2].map(seed => fixturePng(seed))
  const asUpload = (data, name) => ({ type: 'image', mediaType: 'image/png', name, data: data.toString('base64') })
  const ids = uploads.map(data => 'sha256:' + digest(data))
  await promptSession(sessionId, 'Отредактируй второе вложение, используя первое как цветовой референс.',
    uploads.map(data => asUpload(data, 'image.png')))
  const second = await completeTurn(sessionId, 2)
  const edit = second.find(event => event.type === 'tool/call' && event.data.turn === 2 && event.data.name === toolName)
  const editArgs = JSON.parse(edit?.data.arguments ?? '{}')
  assert.equal(editArgs.type, 'edit')
  assert.deepEqual(editArgs.image_ids, ids.toReversed())
  await promptSession(sessionId, 'Создай новую композицию по двум вложениям из прошлого сообщения.')
  const third = await completeTurn(sessionId, 3)
  const generated = third.find(event => event.type === 'tool/call' && event.data.turn === 3 && event.data.name === toolName)
  const inspiredArgs = JSON.parse(generated?.data.arguments ?? '{}')
  assert.equal(inspiredArgs.type, 'generation')
  assert.deepEqual(inspiredArgs.image_ids, ids)

  const source = fixturePng(3)
  await writeFile(new URL('workspace/fixture-source.png', stage), source, { flag: 'wx' })
  await promptSession(sessionId, 'Перекрась изображение в файле fixture-source.png в цвет вложенного референса.',
    [asUpload(uploads[0], 'fixture-reference.png')])
  const fourth = await completeTurn(sessionId, 4)
  const calls = fourth.filter(event => event.type === 'tool/call' && event.data.turn === 4)
  assert.deepEqual(calls.map(event => event.data.name), ['read_image', toolName])
  const [read, editWorkspace] = calls
  assert.deepEqual(JSON.parse(read.data.arguments), { file_path: 'fixture-source.png' })
  const readResult = fourth.find(event => event.type === 'tool/result' && event.data.message.source.callId === read.data.callId)
  assert.ok(readResult && !readResult.data.message.isError)
  const readId = readResult.data.message.content.find(block => block.type === 'image')?.attachment.attachmentId
  assert.equal(readId, 'sha256:' + digest(source))
  const workspaceArgs = JSON.parse(editWorkspace.data.arguments)
  assert.equal(workspaceArgs.type, 'edit')
  assert.deepEqual(workspaceArgs.image_ids, [readId, ids[0]])
  const cards = fourth.filter(event => event.type === 'deliverables/presented')
  assert.deepEqual(cards.map(card => card.data.turn), [1, 2, 3, 4])

  const other = catalog.groups.find(group => group.id !== route && group.models.length)
  assert.ok(other, 'The fixture needs a second provider for the scope check')
  await rpc('session/selectModel', { request: { sessionId, provider: other.id, model: other.models[0].id } })
  assert.equal(await listed(), false)
  await rpc('session/selectModel', { request: { sessionId, provider: route, model: model.id, reasoningEffort: 'low' } })
  assert.equal(await listed(), true)

  const bundles = await rpc('pluginManager/listBundles')
  const row = bundles.find(bundle => bundle.name === 'dsh-codex-oauth')?.rows.find(entry => entry.rowId === 'codex-oauth-images')
  assert.ok(row?.entryId, 'Could not identify the image tool component')
  await rpc('pluginManager/setPluginEnabled', { id: row.entryId, enabled: false })
  assert.equal(await listed(), false)
  await rpc('pluginManager/setPluginEnabled', { id: row.entryId, enabled: true })
  assert.equal(await listed(), true)
  console.log(JSON.stringify({ skillLoaded: true, transparentRequest: true, orderedSameNameAttachments: true,
    generationByReference: true, workspaceReadThenEdit: true,
    hiddenOnOtherProvider: true, hiddenWhenToolDisabled: true, restoredWithoutNewTurn: true, cards: cards.length }))
}

async function verifyImageOptions(sessionId) {
  const twoAttachments = [1, 2].map(seed => ({ type: 'image', mediaType: 'image/png', name: 'image.png', data: fixturePng(seed).toString('base64') }))
  await promptSession(sessionId, 'Отредактируй второе вложение по первому.', twoAttachments)
  const first = await completeTurn(sessionId, 1)
  const data = first.find(event => event.type === 'tool/result')?.data
  const result = data?.message
  assert.ok(result && !result.isError, JSON.stringify(result?.content))
  const content = result.content
  const pngs = content.filter(block => block.type === 'image')
  assert.equal(pngs.length, 2)
  const messages = content.filter(block => block.type === 'text').map(block => block.text).join(' ')
  assert.doesNotMatch(messages, /Codex returned|Codex image warning|Count: requested|Size: requested|Quality: requested/)
  assert.deepEqual(data.meta.actual.n, 2)
  assert.match(data.meta.warnings.join(' '), /Count: requested 3; received 2/)
  assert.match(data.meta.warnings.join(' '), /Size: requested 1536x1024; received 900x750, 96x96/)
  assert.match(data.meta.warnings.join(' '), /Quality: requested high; received low/)
  const readOnly = process.env.DSH_PERMISSION_MODE === 'read-only'
  const cards = first.filter(event => event.type === 'deliverables/presented').flatMap(event => event.data.files)
  assert.equal(cards.length, readOnly ? 0 : 2)
  if (cards.length) assert.notEqual(cards[0].path, cards[1].path)
  for (const [index, { attachment }] of pngs.entries()) {
    const downloaded = await rpc('session/attachment', { request: { sessionId, attachment } })
    if (index === 1) assert.match(attachment.mediaType, /^image\/(jpeg|webp)$/)
    if (cards.length) assert.deepEqual(await readFile(cards[index].path),
      index === 0 ? Buffer.from(downloaded.data, 'base64') : await fixturePngWithMetadata())
  }

  await promptSession(sessionId, 'Создай GIF из двух кадров.')
  const second = await completeTurn(sessionId, 2)
  const gifData = second.filter(event => event.type === 'tool/result').at(-1)?.data
  const gifResult = gifData?.message
  assert.ok(gifResult && !gifResult.isError, JSON.stringify(gifResult?.content))
  const file = gifResult.content.find(block => block.type === 'file')?.attachment
  assert.equal(file?.attachmentId, 'sha256:' + digest(fixtureGif))
  assert.doesNotMatch(gifResult.content.map(block => block.text ?? '').join(' '), /Codex returned|Codex image warning/)
  assert.match(gifData.meta.warnings.join(' '), /frame duration .*requested 250; received 200, 300/)
  const gifCard = second.filter(event => event.type === 'deliverables/presented').at(-1)?.data.files[0]
  if (readOnly) {
    assert.equal(gifCard, undefined)
    assert.deepEqual(await readdir(resolve(directory, 'workspace')), [])
  } else {
    assert.match(gifCard?.path ?? '', /\.gif$/)
    assert.deepEqual(await readFile(gifCard.path), fixtureGif)
  }
  const gifPath = '/plugins/dsh-codex-oauth/image-file'
  const downloadPath = gifPath + '?' + new URLSearchParams({ session: sessionId, id: file.attachmentId })
  const download = await request(downloadPath)
  assert.equal(download.status, 200)
  assert.equal(download.headers.get('content-type'), 'image/gif')
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), fixtureGif)
  assert.equal((await request(downloadPath, { authenticated: false })).status, 401)
  assert.equal((await request(downloadPath, { headers: { Origin: 'https://foreign.invalid' } })).status, 403)
  assert.equal((await request(downloadPath.replace(sessionId, 'session-' + randomUUID()))).status, 404)
  assert.equal((await request(downloadPath.replace(file.attachmentId.slice(7), '0'.repeat(64)))).status, 404)

  await promptSession(sessionId, 'Проверь отказ GIF.')
  const third = await completeTurn(sessionId, 3)
  const refusal = third.filter(event => event.type === 'tool/result').at(-1)?.data.message
  assert.equal(refusal?.isError, true)
  assert.match(refusal.content.map(block => block.text ?? '').join(' '), /GIF output is not enabled/)
  assert.equal(third.filter(event => event.type === 'deliverables/presented').length, readOnly ? 0 : 2)
  console.log(JSON.stringify({ orderedSameNameInputs: 2, pngs: 2, mismatches: ['count', 'size', 'quality'],
    normalizedPreview: true, gifPreserved: true, gifUnavailableReported: true, readOnly }))
}

async function skillSettings() {
  const { namespaces } = await rpc('settings/describe')
  const setting = namespaces.find(entry => entry.ns === 'codex-oauth-images')
  assert.equal(typeof setting?.value.skillMarkdown, 'string')
  assert.doesNotMatch(JSON.stringify(setting.schema), /"type":"transform"|"callback":/)
  return setting
}

if (mode === 'check-release') {
  await releaseTest({ request, rpc })
  console.log('Codex OAuth release check passed')
  process.exit()
}
if (mode === 'verify-search') {
  const sessions = JSON.parse(await readFile(new URL('search-sessions.json', stage), 'utf8'))
  for (const id of sessions) assert.match(assistantText(await completeTurn(id, 1)), nasaCitation)
  console.log(JSON.stringify({ citationsRestored: sessions.length }))
  process.exit()
}

async function verifyFast(sessionId, modelId) {
  const params = new URLSearchParams({ session: sessionId, model: modelId })
  const path = fastPath + '?' + params
  const set = (enabled, headers) => request(path + '&enabled=' + enabled, {
    method: 'PUT', headers: { 'content-type': 'application/json', ...headers },
  })
  assert.deepEqual(await (await request(path)).json(), { available: true, enabled: false })
  assert.equal((await set(true, { 'sec-fetch-site': 'cross-site' })).status, 403)
  for (const [index, enabled] of [false, true, false].entries()) {
    if (index > 0) assert.deepEqual(await (await set(enabled)).json(), { available: true, enabled })
    await promptSession(sessionId, 'Проверь режим ответа.')
    const events = await completeTurn(sessionId, index + 1)
    assert.ok(events.some(event => event.type === 'assistant/message' && event.data.turn === index + 1))
  }
  console.log(JSON.stringify({ standardFastStandard: true }))
}

async function verifyModels(modelId) {
  const { namespaces } = await rpc('settings/describe')
  const setting = namespaces.find(entry => entry.ns === 'codex-oauth-provider')
  assert.ok(setting)
  const initial = await (await request(modelsPath)).json()
  const original = initial.find(model => model.id === modelId)
  assert.ok(original)
  const set = (revision, value) => rpc('settings/mutate', { ns: setting.ns, expectedRevision: revision,
    ops: [{ op: 'set', path: ['modelPreferences'], value }],
  })
  async function visible() {
    const catalog = await rpc('session/modelCatalog')
    return catalog.groups.find(group => group.id === route)?.models.find(model => model.id === modelId)
  }
  const label = (await visible())?.name === 'Моя модель' ? 'Другая модель' : 'Моя модель'
  const renamed = await set(setting.revision, { [modelId]: { label, hidden: false } })
  assert.equal((await visible())?.name, label)
  await assert.rejects(set(setting.revision, {}), /settings\/conflict/)
  const hidden = await set(renamed.revision, { [modelId]: { label, hidden: true } })
  assert.equal(await visible(), undefined)
  assert.deepEqual(await (await request(modelsPath)).json(), initial)
  await set(hidden.revision, {})
  assert.equal((await visible())?.name, original.name)
  console.log(JSON.stringify({ renamed: true, hidden: true, restored: true, staleRevisionRejected: true }))
}

if (mode === 'status') {
  const { signedIn, phase, code, catalog, quotas } = await stat()
  console.log(JSON.stringify({ signedIn, phase, deviceCodeReady: !!code, catalog, quotas }))
  process.exit()
}
if (mode === 'verify-skill') {
  const setting = await skillSettings()
  assert.match(setting.value.skillMarkdown, /Синтетическая правка инструкции/)
  const result = await rpc('settings/mutate', { ns: setting.ns, expectedRevision: setting.revision,
    ops: [{ op: 'unset', path: ['skillMarkdown'] }],
  })
  assert.doesNotMatch(result.value.skillMarkdown, /Синтетическая правка инструкции/)
  console.log(JSON.stringify({ persistedAndRestored: true }))
  process.exit()
}
async function installSearchFixture(spec) {
  const result = await rpc('pluginManager/installBundle', { spec, options: { enabled: true, requestId: randomUUID() } })
  assert.equal(result.application, 'applied')
}

async function verifySearchUpgrade(legacyBundle, currentBundle) {
  async function searchForm() {
    return (await rpc('settings/describe')).namespaces.find(entry => entry.ns === searchComponent)
  }
  await installSearchFixture(legacyBundle)
  const original = await searchForm()
  const retired = { execution: 'hosted', country: 'US', city: 'Boston', search_context_size: 'high' }
  const legacyFields = Object.fromEntries(Object.entries(retired).filter(([key]) => Object.hasOwn(original.value, key)))
  const legacy = { ...legacyFields, mode: 'live', allowed_domains: 'nasa.gov', blocked_domains: 'images.nasa.gov',
    skillMarkdown: original.base.skillMarkdown.trimEnd() + '\n\nПользовательский навык со старого стенда.\n' }
  const edits = values => Object.entries(values).map(([key, value]) => ({ op: 'set', path: [key], value }))
  await rpc('settings/mutate', { ns: original.ns, expectedRevision: original.revision, ops: edits(legacy) })
  await installSearchFixture(currentBundle)

  const upgraded = await searchForm()
  for (const [key, value] of Object.entries(legacy)) {
    if (Object.hasOwn(retired, key)) assert.equal(Object.hasOwn(upgraded.value, key), false)
    else assert.equal(upgraded.value[key], value)
  }
  const blocked_domains = 'science.nasa.gov'
  await rpc('settings/mutate', { ns: upgraded.ns, expectedRevision: upgraded.revision, ops: edits({ blocked_domains }) })
  await installSearchFixture(legacyBundle)
  const rolledBack = await searchForm()
  for (const [key, value] of Object.entries({ ...legacy, blocked_domains })) assert.equal(rolledBack.value[key], value)

  await installSearchFixture(currentBundle)
  console.log(JSON.stringify({ upgradedSearchSettings: true, customSkillPreserved: true,
    rollbackSettingsPreserved: true, retiredFields: Object.keys(legacyFields) }))
}

if (mode === 'start' || fixture) {
  if (search && !(await rpc('pluginManager/listBundles')).some(bundle => bundle.name === packageName)) {
    const currentBundle = '/opt/harness/bundles/dsh-codex-oauth.tgz'
    const legacyBundle = process.env.DSH_CODEX_FIXTURE_LEGACY_BUNDLE
    if (legacyBundle) await verifySearchUpgrade(legacyBundle, currentBundle)
    else await installSearchFixture(currentBundle)
  }
  await verifyInstalled(request)
  if (fixture && process.env.DSH_CODEX_EGRESS_FIXTURE === '1') {
    const describe = await rpc('settings/describe')
    const setting = describe.namespaces.find(entry => entry.ns === 'codex-oauth-provider')
    if (!search) assert.equal(setting?.value.useModelEgress, false, 'Expected direct transport by default')
    assert.equal(setting.autoGenerate, false, 'Expected the settings page owned by the plugin')
    const result = setting.value.useModelEgress ? setting : await rpc('settings/mutate', {
      ns: setting.ns, expectedRevision: setting.revision,
      ops: [{ op: 'set', path: ['useModelEgress'], value: true }],
    })
    assert.equal(result.value.useModelEgress, true)
  }
  if (fixture && !(await stat()).signedIn) {
    const begin = await request(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' } })
    assert.equal(begin.status, 202, 'Native OAuth did not accept fixture sign-in')
    for (let attempt = 0; attempt < 20 && !(await stat()).signedIn; attempt++) await wait(500)
  }
  assert.equal((await stat()).signedIn, true, 'ChatGPT is awaiting device confirmation')
  const catalog = await rpc('session/modelCatalog')
  const group = catalog.groups.find(group => group.id === route)
  assert.ok(group?.models.length, 'Codex OAuth catalog is empty')
  assert.equal(group.name, 'Codex OAuth')
  const model = group.models.find(row => row.id === 'gpt-6.2-sol') ??
    group.models.find(row => row.reasoning?.efforts.some(level => level.id === 'low'))
  assert.ok(model?.reasoning?.efforts.some(level => level.id === 'low'), 'Codex low effort missing')
  const response = await request(quotaPath)
  assert.equal(response.status, 200)
  const { windows } = await response.json()
  assert.ok(windows.some(window => window.bucket === 'codex'), 'Codex quotas are empty')
  console.log(JSON.stringify({ models: group.models.length, model: model.id,
    efforts: model.reasoning.efforts.map(level => level.id), defaultEffort: model.reasoning.defaultEffort,
    quotaWindows: windows.map(({ bucket, durationSeconds }) => ({ bucket, durationSeconds })) }))
  const state = new URL('smoke-session.json', stage)
  const workspacePath = process.env.DSH_CODEX_FIXTURE_WORKSPACE ?? resolve(directory, 'workspace')
  const { workspace } = await rpc('workspace/create', { request: { path: workspacePath } })
  const { sessionId } = await rpc('session/create', { request: { workspaceId: workspace.workspaceId } })
  const title = search ? 'Codex OAuth — проверка веб-поиска'
    : fixture ? 'Codex OAuth — синтетический PNG' : 'Codex OAuth — проверка PNG'
  await rpc('session/rename', { request: { sessionId, title } })
  const { selected } = await rpc('session/selectModel', {
    request: { sessionId, provider: group.id, model: model.id, reasoningEffort: 'low' },
  })
  assert.equal(selected.reasoningEffort, 'low')
  if (search) { await verifySearch(sessionId, workspace.workspaceId, model.id); process.exit() }
  await writeFile(state, JSON.stringify({ sessionId, title }), { flag: 'wx', mode: 0o600 })
  if (mode === 'fixture-prepare') process.exit()
  if (imageOptions) {
    await verifyImageOptions(sessionId)
    process.exit()
  }
  if (controls) {
    await verifyModels(model.id)
    await verifyFast(sessionId, model.id)
    process.exit()
  }
  if (skill) {
    await verifySkill(sessionId, catalog, model)
    process.exit()
  }
  const prompt = fixture ? 'Сгенерируй синтетический PNG' :
    'Квадратная студийная фотография терракотовой керамической чашки на светло-синем столе, без текста'
  const text = `Вызови инструмент ${toolName} ровно один раз с type: generation и промптом «${prompt}». Затем ответь одной строкой.`
  await promptSession(sessionId, text)
  console.log(JSON.stringify({ sessionId, title, queued: true }))
}

const { sessionId, title } = JSON.parse(await readFile(new URL('smoke-session.json', stage), 'utf8'))
for (let attempt = 0; attempt < (mode === 'verify' ? 1 : 65); attempt++) {
  const events = await eventsOf(sessionId)
  const turnEnd = events.findIndex(event => event.type === 'turn/end')
  if (turnEnd >= 0) {
    const results = events.slice(0, turnEnd).filter(event => event.type === 'tool/result')
    const pngs = results.flatMap(event => (event.data.message.content ?? [])
      .filter(part => part.type === 'image' && part.attachment?.mediaType === 'image/png'))
    assert.equal(pngs.length, 1)
    assert.equal(results.length, 1)
    assert.equal(results[0].data.message.isError === true, false)
    const { attachment } = pngs[0]
    const read = await rpc('session/attachment', { request: { sessionId, attachment } })
    const data = Buffer.from(read.data, 'base64')
    const sha256 = digest(data)
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(data.length, attachment.bytes)
    assert.equal(data.readUInt32BE(16), attachment.width)
    assert.equal(data.readUInt32BE(20), attachment.height)
    if (fixture) assert.equal(sha256, recall ? digest(fixturePng(1)) :
      '9c6aeea45bfee02e275c86da15f90471e32f1afcc47203a493f63a1f6327c1b4')
    const textParts = results[0].data.message.content.flatMap(part => part.type === 'text' ? [part.text] : [])
    const workspaceFile = textParts
      .map(text => /^Saved in workspace: (generated-images\/\d{4}-\d{2}-\d{2}\/codex-image-[a-f0-9-]{36}\.png)$/.exec(text)?.[1])
      .find(Boolean)
    if (mode === 'fixture-read-only') {
      assert.ok(textParts.includes('Workspace copy unavailable: read-only'))
      assert.deepEqual(await readdir(resolve(directory, 'workspace')), [])
    } else if (mode !== 'verify') assert.ok(workspaceFile, textParts.join('\n') || 'Workspace copy missing')
    if (workspaceFile && mode !== 'verify') {
      assert.equal(digest(await readFile(resolve(directory, 'workspace', workspaceFile))), sha256)
    }
    const cards = events.slice(0, turnEnd).filter(event => event.type === 'deliverables/presented')
    if (mode !== 'verify') {
      assert.equal(events.find(event => event.type === 'tool/call')?.data.name, toolName)
      assert.deepEqual(cards.flatMap(event => event.data.files.map(file => file.path)),
        workspaceFile ? [resolve(directory, 'workspace', workspaceFile)] : [])
    }
    const saved = new URL('smoke-original.png', stage)
    if (mode === 'verify') assert.equal(digest(await readFile(saved)), sha256)
    else await writeFile(saved, data, { mode: 0o600 })
    console.log(JSON.stringify({ sessionId, title, mediaType: attachment.mediaType, bytes: data.length,
      width: attachment.width, height: attachment.height, sha256, workspaceFile }))
    if (recall) await verifyRecall(sessionId, results[0], attachment.attachmentId, workspaceFile)
    process.exit()
  }
  if (mode !== 'verify') await wait(2000)
}
throw new Error('No complete PNG turn')

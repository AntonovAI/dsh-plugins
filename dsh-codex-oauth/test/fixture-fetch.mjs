// Preload for a disposable local DSH process and its OAuth worker.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { zstdDecompressSync } from 'node:zlib'
import { setTimeout as wait } from 'node:timers/promises'
import { savedImagePrefix, searchToolName, toolName } from '../src/shared/contract.ts'
import { fixtureGif, fixturePng, fixturePngWithMetadata } from './fixture-png.mjs'

const originalFetch = globalThis.fetch
const account = 'synthetic-codex-account'
const jwtBody = Buffer.from(JSON.stringify({ 'https://api.openai.com/auth': { chatgpt_account_id: account } })).toString('base64url')
const access = 'e30.' + jwtBody + '.fixture'
const png = 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAABLklEQVR4nO3bUVEEQRBEwbOCCSRg5IziDBzAETvVXRtkxBMwld89j7f3p37osf6C8gABAgQIUHGAAAECBKg4QIAAAQJUHCBA9wX6+vx4vX8E9CeXdalRoIs0K0xDQAdphpkmgEI6M0ZZoCjNDFMQaEwnapQCGtbJGUWAVnRCRueBFnUSRoeB1nWOGwEaBFp3SRgdA1oXCRkBGgFat8gZAcoDrStEjQAB2gVa3582AgQIECBAgABVBwgQIECAigME6L5A/UYX1wECtA7UbHR9GqARoE6jI7sATQG1GZ0a5T4IUBVQg9HZOa5cN4C2jBJDXNrvAU0a5Sb47VMAlDMaeLkfh01AR5iGX+vXczHQLQIECBAgQMUBAgQIEKDiAAECBAhQcYAAAQIEqDhAv/QNsFmItk5rxsUAAAAASUVORK5CYII='
let responses = 0
let images = 0
const recall = process.env.DSH_CODEX_RECALL_FIXTURE === '1'
const skill = process.env.DSH_CODEX_SKILL_FIXTURE === '1'
const imageOptions = process.env.DSH_CODEX_IMAGE_OPTIONS_FIXTURE === '1'
const controls = process.env.DSH_CODEX_CONTROLS_FIXTURE === '1'
const browser = process.env.DSH_CODEX_BROWSER_FIXTURE === '1'
const gateway = process.env.DSH_CODEX_EGRESS_FIXTURE === '1'
const search = process.env.DSH_CODEX_SEARCH_FIXTURE === '1'
const fixtureModel = search ? 'gpt-6.2-sol' : 'synthetic-codex'
const id = encoded => 'sha256:' + createHash('sha256').update(Buffer.from(encoded, 'base64')).digest('hex')
const large = recall || skill || imageOptions ? [fixturePng(1).toString('base64'), fixturePng(2).toString('base64')] : []
const workspaceImage = skill ? fixturePng(3).toString('base64') : ''

function outputBlocks(input, callId) {
  const entry = input.find(entry => entry.type === 'function_call_output' && entry.call_id === callId)
  assert.ok(entry, 'Missing tool output: ' + callId)
  return typeof entry.output === 'string' ? [{ type: 'input_text', text: entry.output }] : entry.output
}

function searchResponse(request, index) {
  const prompt = request.input.filter(item => item.role === 'user' && Array.isArray(item.content))
    .flatMap(item => item.content).findLast(part => /Fixture search (NASA|standalone|disabled)/.test(part.text))?.text
  assert.ok(prompt, 'Search prompt is missing from the transcript')
  const disabled = prompt.includes('Fixture search disabled')
  const tool = request.tools?.find(tool => tool.type === 'web_search')
  const instructions = request.input.filter(item => Array.isArray(item.content)).flatMap(item => item.content)
    .findLast(part => part.text?.includes('<available_skills>'))?.text ?? request.instructions ?? ''
  // pi-ai declares tools admitted mid-chat in the request history.
  const addedTools = request.input.filter(item => item.type === 'tool_search_output' || item.type === 'additional_tools')
    .flatMap(item => item.tools)
  const standalone = [...(request.tools ?? []), ...addedTools].find(tool => tool.name === searchToolName)
  if (prompt.includes('Fixture search standalone')) {
    assert.equal(tool, undefined)
    assert.equal(standalone?.type, 'function')
    assert.deepEqual(standalone.parameters.properties.search_context_size.enum, ['low', 'medium', 'high'])
    assert.match(instructions, /codex-web-search/)
    const calls = request.input.filter(item => item.type === 'function_call_output')
    if (calls.some(item => item.call_id === 'call_search_card')) {
      assert.match(outputBlocks(request.input, 'call_search_card').map(block => block.text ?? '').join(' '), /turn0search0/)
      return fixtureResponse(fixtureText(index, '[NASA](https://www.nasa.gov/): 14 октября 2024 года.'), index)
    }
    if (calls.some(item => item.call_id === 'call_search_skill')) {
      assert.match(outputBlocks(request.input, 'call_search_skill').map(block => block.text ?? '').join(' '), /Local fixture instruction/)
      return fixtureResponse(fixtureCall('search_card', searchToolName, { search_query: [{ q: 'NASA Europa Clipper' }],
        user_location: { city: ' Boston ' }, search_context_size: 'low' }), index)
    }
    return fixtureResponse(fixtureCall('search_skill', 'skill', { name: 'codex-web-search' }), index)
  }
  assert.equal(request.tools?.find(tool => tool.name === searchToolName), undefined)
  if (disabled) {
    assert.equal(tool, undefined)
    assert.doesNotMatch(instructions, /codex-web-search/)
  }
  else {
    assert.deepEqual(tool, { type: 'web_search', external_web_access: true, indexed_web_access: true,
      filters: { allowed_domains: ['nasa.gov'], blocked_domains: ['images.nasa.gov'] } })
    assert.ok(request.include.includes('web_search_call.action.sources'))
    assert.match(instructions, /codex-web-search/)
  }
  const url = 'https://www.nasa.gov/news-release/liftoff-nasas-europa-clipper-sails-toward-ocean-moon-of-jupiter/'
  const text = disabled ? 'Обычный ответ.' : '🚀 NASA: запуск 14 октября 2024 года.'
  const annotation = { type: 'url_citation', url, title: 'NASA', start_index: 2, end_index: 6 }
  const item = { id: 'ws_fixture_' + index, type: 'web_search_call', status: 'completed',
    action: { type: 'search', sources: [{ url }] } }
  const message = { id: 'msg_fixture_' + index, type: 'message', role: 'assistant', status: 'completed',
    content: [{ type: 'output_text', text, annotations: disabled ? [] : [annotation] }] }
  const outputIndex = disabled ? 0 : 1
  const events = [
    ...disabled ? [] : [
      { type: 'response.web_search_call.in_progress', item_id: item.id, output_index: 0 },
      { type: 'response.web_search_call.searching', item_id: item.id, output_index: 0 },
      { type: 'response.web_search_call.completed', item_id: item.id, output_index: 0 },
      { type: 'response.output_item.done', item, output_index: 0 },
    ],
    { type: 'response.output_item.added', item: { ...message, content: [] }, output_index: outputIndex },
    { type: 'response.content_part.added', output_index: outputIndex, part: { type: 'output_text', text: '', annotations: [] } },
    { type: 'response.output_text.delta', output_index: outputIndex, content_index: 0, delta: text },
    ...disabled ? [] : [{ type: 'response.output_text.annotation.added', item_id: message.id,
      output_index: outputIndex, content_index: 0, annotation_index: 0, annotation }],
    { type: 'response.output_item.done', item: message, output_index: outputIndex },
    { type: 'response.completed', response: { id: 'resp_fixture_' + index, status: 'completed', output: disabled ? [message] : [item, message] } },
  ]
  // The Codex subscription endpoint can return SSE without Content-Type.
  return new Response(Buffer.from(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join('')))
}

function fixtureCall(id, name, args) {
  return { type: 'function_call', id: 'fc_' + id, call_id: 'call_' + id, name, arguments: JSON.stringify(args) }
}

function fixtureText(index, value) {
  return { type: 'message', id: 'msg_fixture_' + index, role: 'assistant', phase: 'final_answer',
    content: [{ type: 'output_text', text: value, annotations: [] }] }
}

function fixtureResponse(item, index) {
  const events = [
    { type: 'response.output_item.added', output_index: 0, item },
    { type: 'response.output_item.done', output_index: 0, item: { ...item, status: 'completed' } },
    { type: 'response.completed', response: { id: 'resp_fixture_' + index, status: 'completed', output: [item] } },
  ]
  return new Response(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join(''),
    { headers: { 'content-type': 'text/event-stream' } })
}

function imageIds(blocks, name) {
  const marker = JSON.stringify(name) + ' ('
  return blocks.flatMap(block => {
    const match = block.text?.split(marker)[1]?.match(/^(sha256:[0-9a-f]{64})\)/)
    return match ? [match[1]] : []
  })
}

function userImageIds(request, name) {
  return request.input.filter(item => item.role === 'user').map(item => imageIds(item.content, name))
    .findLast(ids => ids.length > 0) ?? []
}

function skillResponse(request, index) {
  switch (index) {
    case 1:
      assert.ok(request.input.some(item => item.role === 'user' && item.content.some(part =>
        part.type === 'input_text' && part.text.includes('<available_skills>') && part.text.includes('codex-images'))))
      return fixtureCall('skill', 'skill', { name: 'codex-images' })
    case 2: {
      const markdown = outputBlocks(request.input, 'call_skill').map(part => part.text ?? '').join('\n')
      for (const instruction of ['type: generation', 'type: edit', 'image_ids', 'read_image',
        'background: "transparent"', 'Синтетическая правка инструкции.']) {
        assert.ok(markdown.includes(instruction), 'Missing skill instruction: ' + instruction)
      }
      assert.doesNotMatch(markdown, /transparent_background|`(?:operation|source|references)`/)
      return fixtureCall('generate', toolName, { type: 'generation', prompt: 'A cutout', background: 'transparent' })
    }
    case 3:
      assert.ok(outputBlocks(request.input, 'call_generate').some(part => part.type === 'input_image'))
      return fixtureText(index, 'Первый PNG готов.')
    case 4: {
      const ids = userImageIds(request, 'image.png')
      assert.deepEqual(ids, large.map(id))
      return fixtureCall('edit', toolName, { type: 'edit', image_ids: ids.toReversed(), prompt: 'Edit using reference' })
    }
    case 5:
      assert.ok(outputBlocks(request.input, 'call_edit').some(part => part.type === 'input_image'))
      return fixtureText(index, 'Правка по референсу готова.')
    case 6: {
      const ids = userImageIds(request, 'image.png')
      assert.deepEqual(ids, large.map(id))
      return fixtureCall('inspired', toolName, { type: 'generation', image_ids: ids, prompt: 'A new composition' })
    }
    case 7:
      assert.ok(outputBlocks(request.input, 'call_inspired').some(part => part.type === 'input_image'))
      return fixtureText(index, 'Новая композиция готова.')
    case 8:
      return fixtureCall('read_workspace', 'read_image', { file_path: 'fixture-source.png' })
    case 9: {
      const source = imageIds(outputBlocks(request.input, 'call_read_workspace'), 'fixture-source.png')
      const reference = userImageIds(request, 'fixture-reference.png')
      assert.deepEqual(source, [id(workspaceImage)])
      assert.deepEqual(reference, [id(large[0])])
      return fixtureCall('edit_workspace', toolName, { type: 'edit', image_ids: [...source, ...reference],
        prompt: 'Recolor the workspace image using the reference' })
    }
    case 10:
      assert.ok(outputBlocks(request.input, 'call_edit_workspace').some(part => part.type === 'input_image'))
      return fixtureText(index, 'Файл рабочей области отредактирован.')
    default: assert.fail('Unexpected additional Responses request')
  }
}

function recallResponse(request, index) {
  switch (index) {
    case 1: return fixtureCall('fixture', toolName, { type: 'generation', prompt: 'Synthetic PNG' })
    case 2: {
      const text = outputBlocks(request.input, 'call_fixture').find(block => block.text?.includes(savedImagePrefix))?.text
      const file = text?.split('\n').find(line => line.startsWith(savedImagePrefix))?.slice(savedImagePrefix.length)
      assert.ok(file)
      return fixtureText(index, `![PNG](<${file}>)`)
    }
    case 3: return fixtureCall('second', toolName, { type: 'generation', prompt: 'Second synthetic PNG' })
    case 4:
      assert.ok(outputBlocks(request.input, 'call_second').some(block => block.type === 'input_image'))
      return fixtureText(index, 'Второй PNG готов.')
    case 5: {
      const old = outputBlocks(request.input, 'call_fixture')
      assert.ok(old.every(block => block.type !== 'input_image'), 'Original still inline before recall')
      const text = old.map(block => block.text ?? '').join('\n')
      assert.match(text, /image omitted to fit request image limits/)
      const path = /Normalized copy \(read-only; may be resized or re-encoded\): ("(?:\\.|[^"\\])*")/.exec(text)?.[1]
      assert.ok(path, 'Offload marker has no readable attachment path')
      assert.ok(request.input.filter(item => item.role === 'user').at(-1)?.content.every(block => block.type !== 'input_image'))
      return fixtureCall('recall', 'read_image', { file_path: JSON.parse(path) })
    }
    case 6:
      assert.equal(outputBlocks(request.input, 'call_recall').find(block => block.type === 'input_image')?.image_url,
        'data:image/png;base64,' + large[0], 'Recalled bytes must match the first PNG')
      return fixtureText(index, 'Первый PNG снова в контексте.')
    case 7:
      assert.ok(request.input.filter(item => item.role === 'user').at(-1)?.content.every(block => block.type !== 'input_image'))
      return fixtureCall('edit', toolName, { type: 'edit', image_ids: [id(large[0])], prompt: 'Make the boat red' })
    case 8:
      assert.ok(outputBlocks(request.input, 'call_edit').some(block => block.type === 'input_image'))
      return fixtureText(index, 'Правка готова.')
    default: assert.fail('Unexpected extra Responses request')
  }
}

function imageOptionsResponse(request, index) {
  switch (index) {
    case 1:
      return fixtureCall('options', toolName, { type: 'edit', prompt: 'Edit two same-name inputs', image_ids: [id(large[1]), id(large[0])],
        n: 3, size: '1536x1024', quality: 'high', background: 'opaque' })
    case 2: {
      const result = outputBlocks(request.input, 'call_options')
      assert.ok(result.some(block => block.type === 'input_image'))
      assert.doesNotMatch(result.map(block => block.text ?? '').join(' '), /Codex returned|Codex image warning|Count: requested/)
      return fixtureText(index, 'Два изображения готовы.')
    }
    case 3:
      return fixtureCall('gif', toolName, { type: 'generation', prompt: 'Animate two frames', output: { format: 'gif', frame_count: 2, frame_duration_ms: 250 } })
    case 4:
      assert.match(outputBlocks(request.input, 'call_gif').map(block => block.text ?? '').join(' '), /frame durations: 200, 300 ms/)
      return fixtureText(index, 'Анимация готова.')
    case 5:
      return fixtureCall('disabled', toolName, { type: 'generation', prompt: 'Unavailable GIF', output: { format: 'gif' } })
    case 6:
      assert.match(outputBlocks(request.input, 'call_disabled').map(block => block.text ?? '').join(' '), /GIF output is not enabled/)
      return fixtureText(index, 'На этом аккаунте GIF недоступен.')
    default: assert.fail('Unexpected image options fixture step')
  }
}

async function fixtureFetch(input, init) {
  let url = new URL(input instanceof Request ? input.url : input)
  if (gateway && url.origin === 'http://model-egress:8080') {
    assert.ok(init?.dispatcher)
    assert.equal(init?.redirect, 'error')
    if (url.pathname.startsWith('/codex-auth/')) {
      url = new URL(url.pathname.slice('/codex-auth'.length), 'https://auth.openai.com')
    } else {
      const path = url.pathname === '/codex/usage' ? '/wham/usage' : url.pathname
      url = new URL('/backend-api' + path, 'https://chatgpt.com')
    }
  } else if (gateway) {
    assert.ok(!['https://auth.openai.com', 'https://chatgpt.com'].includes(url.origin), 'The plugin bypassed the gateway')
  }
  if (url.protocol !== 'https:' || (search && url.origin === 'https://fixture:8443')) return originalFetch(input, init)
  if (skill && url.origin === 'https://api.deepseek.com' && url.pathname.endsWith('/models')) {
    return Response.json({ data: [{ id: 'deepseek-v4-pro', object: 'model', owned_by: 'deepseek',
      api_capabilities: { anthropic_messages: {} } }] })
  }
  if (url.origin === 'https://auth.openai.com') {
    assert.equal(init?.method, 'POST')
    if (url.pathname === '/api/accounts/deviceauth/usercode') {
      return Response.json({ device_auth_id: 'fixture', user_code: 'TEST-0001', interval: 0 })
    }
    if (url.pathname === '/api/accounts/deviceauth/token') {
      return Response.json({ authorization_code: 'fixture', code_verifier: 'fixture' })
    }
    if (url.pathname === '/oauth/token') {
      return Response.json({ access_token: access, refresh_token: 'fixture', expires_in: 3600 })
    }
  }
  if (url.origin === 'https://chatgpt.com') {
    const headers = new Headers(init?.headers)
    assert.equal(headers.get('authorization'), 'Bearer ' + access)
    assert.equal(headers.get('chatgpt-account-id'), account)
    if (url.pathname === '/backend-api/codex/models') {
      return Response.json({ models: [{ slug: fixtureModel, display_name: 'Synthetic Codex', visibility: 'list',
        input_modalities: ['text', 'image'], default_reasoning_level: 'low', supported_reasoning_levels: [{ effort: 'low' }],
        service_tiers: [{ id: 'priority' }], ...(search && { supports_search_tool: true, use_responses_lite: true }) }] })
    }
    if (url.pathname === '/backend-api/wham/usage') {
      return Response.json({ rate_limit: { primary_window: { used_percent: browser ? 35 : 5,
        limit_window_seconds: 604800, reset_at: Math.floor(Date.now() / 1000) + 5 * 86400 } } })
    }
    if (url.pathname === '/backend-api/codex/images/generations') {
      if (imageOptions) {
        const body = JSON.parse(init.body)
        if (body.prompt === 'Unavailable GIF') {
          assert.deepEqual(body, { model: 'gpt-image-2', prompt: 'Unavailable GIF', output_format: 'gif' })
          return Response.json({ detail: 'GIF output is not enabled for this request.' }, { status: 400 })
        }
        assert.deepEqual(body, { model: 'gpt-image-2', prompt: 'Animate two frames', output_format: 'gif', frame_count: 2, frame_duration_ms: 250 })
        return Response.json({ data: [{ b64_json: fixtureGif.toString('base64') }], output_format: 'gif' })
      }
      if (skill) {
        assert.equal(++images, 1)
        assert.deepEqual(JSON.parse(init.body), { model: 'gpt-image-2', prompt: 'A cutout', background: 'transparent' })
        return Response.json({ data: [{ b64_json: png }] })
      }
      if (recall) {
        const prompt = JSON.parse(init.body).prompt
        assert.equal(prompt, ['Synthetic PNG', 'Second synthetic PNG'][images])
        assert.ok(images < large.length)
        return Response.json({ data: [{ b64_json: large[images++] }] })
      }
      assert.equal(++images, 1, 'Image generation must run once')
      assert.equal(JSON.parse(init.body).prompt, 'Synthetic PNG')
      if (browser) await wait(7_000, undefined, { signal: init.signal })
      return Response.json({ data: [{ b64_json: png }] })
    }
    if (url.pathname === '/backend-api/codex/images/edits') {
      if (imageOptions) {
        assert.deepEqual(JSON.parse(init.body), { model: 'gpt-image-2', prompt: 'Edit two same-name inputs',
          size: '1536x1024', quality: 'high', background: 'opaque', n: 3,
          images: [large[1], large[0]].map(input => ({ image_url: 'data:image/png;base64,' + input })) })
        return Response.json({ data: [{ b64_json: large[0] }, { b64_json: (await fixturePngWithMetadata()).toString('base64') }],
          quality: 'low', background: 'opaque' })
      }
      if (skill) {
        const expected = [
          { prompt: 'Edit using reference', inputs: large.toReversed() },
          { prompt: 'Create a new image using the supplied images as references.\n\nA new composition', inputs: large },
          { prompt: 'Recolor the workspace image using the reference', inputs: [workspaceImage, large[0]] },
        ][++images - 2]
        assert.ok(expected, 'Unexpected image edit request')
        assert.deepEqual(JSON.parse(init.body), {
          model: 'gpt-image-2', prompt: expected.prompt,
          images: expected.inputs.map(input => ({ image_url: 'data:image/png;base64,' + input })),
        })
        return Response.json({ data: [{ b64_json: png }] })
      }
      assert.ok(recall)
      assert.equal(++images, 3, 'Exactly one edit should follow two generations')
      assert.deepEqual(JSON.parse(init.body), {
        model: 'gpt-image-2', prompt: 'Make the boat red', images: [{ image_url: 'data:image/png;base64,' + large[0] }],
      })
      return Response.json({ data: [{ b64_json: png }] })
    }
    if (search && url.pathname === '/backend-api/codex/alpha/search') {
      assert.equal(init.method, 'POST')
      assert.equal(init.redirect, 'error')
      const { settings, commands, model } = JSON.parse(init.body)
      assert.equal(model, fixtureModel)
      assert.deepEqual(commands, { search_query: [{ q: 'NASA Europa Clipper' }] })
      assert.deepEqual(settings, { external_web_access: 'indexed', allowed_callers: ['direct'],
        user_location: { type: 'approximate', city: 'Boston' }, search_context_size: 'low' })
      return Response.json({ output: 'NASA: launch on October 14, 2024 [turn0search0]',
        results: [{ ref_id: 'turn0search0', url: 'https://www.nasa.gov/' }] })
    }
    if (url.pathname === '/backend-api/codex/responses') {
      const request = JSON.parse(headers.get('content-encoding') === 'zstd' ? zstdDecompressSync(init.body) : init.body)
      assert.equal(request.model, fixtureModel)
      const effort = request.input.findLast(item => item.type === 'configuration_update')?.reasoning?.effort
        ?? request.reasoning?.effort
      assert.equal(effort, 'low')
      if (search) return searchResponse(request, ++responses)
      const imageTool = request.tools.find(tool => tool.name === toolName)
      assert.ok(imageTool)
      assert.ok(imageTool.parameters.required.includes('type'))
      assert.deepEqual(imageTool.parameters.properties.type.enum, ['generation', 'edit'])
      const index = ++responses
      if (controls) assert.equal(request.service_tier, index === 2 ? 'priority' : undefined)
      const item = imageOptions ? imageOptionsResponse(request, index) : controls ? fixtureText(index, 'Режим проверен.') : skill ? skillResponse(request, index) : recall ? recallResponse(request, index) : index === 1
        ? fixtureCall('fixture', toolName, { type: 'generation', prompt: 'Synthetic PNG' })
        : fixtureText(index, 'PNG готов.')
      if (!imageOptions && !recall && !skill && !controls && index === 2) outputBlocks(request.input, 'call_fixture')
      if (!imageOptions && !recall && !skill && !controls) assert.ok(index <= 2, 'Unexpected additional Responses request')
      return fixtureResponse(item, index)
    }
  }
  throw new Error('Unexpected outbound request in the Antonov Codex fixture: ' + url.origin + url.pathname)
}

globalThis.fetch = async (input, init) => {
  try { return await fixtureFetch(input, init) }
  catch (error) {
    console.error('Local Codex fixture rejected a request', error.stack)
    throw error
  }
}

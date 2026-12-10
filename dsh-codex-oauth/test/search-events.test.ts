import assert from 'node:assert/strict'
import test from 'node:test'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { collectSearchEvents } from '../src/host/search-events.ts'

const nasa = { type: 'url_citation', url: 'https://www.nasa.gov/mission/', title: 'NASA', start_index: 3, end_index: 7 }
const esa = { type: 'url_citation', url: 'https://www.esa.int/', title: 'ESA', start_index: 0, end_index: 3 }

test('collects completed search items and deduplicates validated citations by message, part and index', () => {
  const search = collectSearchEvents()
  search.accept({ type: 'response.web_search_call.searching', item_id: 'ws_1' })
  search.accept({ type: 'response.web_search_call.completed', item_id: 'ws_1' })
  const item = { id: 'ws_1', type: 'web_search_call', status: 'completed', action: { type: 'search', sources: [{ url: nasa.url }] } }
  for (let i = 0; i < 2; i++) search.accept({ type: 'response.output_item.done', output_index: 0, item })
  search.accept({ type: 'response.output_text.annotation.added', item_id: 'msg_1', content_index: 0, annotation_index: 0, annotation: nasa })
  search.accept({ type: 'response.output_item.done', output_index: 1, item: { id: 'msg_1', type: 'message', content: [
    { type: 'output_text', text: '🚀  NASA: launch. ', annotations: [nasa] },
    { type: 'output_text', text: 'ESA.', annotations: [esa, { ...esa, url: 'javascript:alert(1)' }] },
  ] } })
  assert.equal(search.result().completed, false)
  search.accept({ type: 'response.completed' })
  const result = search.result()
  assert.equal(result.completed, true)
  assert.deepEqual(result.calls, [{ id: 'ws_1', action: 'search', sources: [nasa.url] }])
  assert.deepEqual(result.citations.map(({ itemId, contentIndex, annotationIndex, url }) => [itemId, contentIndex, annotationIndex, url]), [
    ['msg_1', 0, 0, nasa.url], ['msg_1', 1, 0, esa.url],
  ])
  assert.equal(search.renderText(0, '🚀  NASA: launch. ESA.'), '🚀  [NASA](<https://www.nasa.gov/mission/>): launch. [ESA](<https://www.esa.int/>).')
  assert.deepEqual(collectSearchEvents().result(), { completed: false, calls: [], citations: [] })
})

test('retains Markdown links, handles overlap, and falls back for an unusable range', () => {
  const search = collectSearchEvents()
  search.accept({ type: 'response.output_item.done', output_index: 0, item: { id: 'msg_1', type: 'message', content: [{
    type: 'output_text', text: '[NASA](https://www.nasa.gov/mission/) and ESA', annotations: [
      { ...nasa, start_index: 1, end_index: 5 }, { ...esa, start_index: 1, end_index: 7 },
      { ...esa, start_index: 100, end_index: 103 },
    ],
  }] } })
  assert.equal(search.renderText(0, '[NASA](https://www.nasa.gov/mission/) and ESA'),
    '[NASA](https://www.nasa.gov/mission/) and ESA\n\n[ESA](<https://www.esa.int/>)')
})

test('renders clickable links outside code and images without changing the destination', () => {
  const url = 'https://www.nasa.gov/?a=1&copy;=2'
  for (const text of ['!NASA', '```md\n[NASA](' + url + ')\n```', '```md\nunclosed example']) {
    const search = collectSearchEvents()
    search.accept({ type: 'response.output_item.done', output_index: 0, item: { id: 'message', type: 'message',
      content: [{ type: 'output_text', text, annotations: [{ ...nasa, url, start_index: 1, end_index: 5 }] }] } })
    const rendered = search.renderText(0, text)
    const nodes = fromMarkdown(rendered).children.flatMap(node => node.type === 'paragraph' ? node.children : [])
    assert.deepEqual(nodes.flatMap(node => node.type === 'link' ? [node.url] : []), [url])
    assert.ok(!nodes.some(node => node.type === 'image'))
  }
})

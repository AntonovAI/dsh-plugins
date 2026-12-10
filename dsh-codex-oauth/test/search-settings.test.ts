import assert from 'node:assert/strict'
import test from 'node:test'
import { parseDomainLines, parseSearchCountry } from '../src/shared/search-settings.ts'
import { parseSearchSkill } from '../src/host/image-skill-content.ts'
import { Config } from '../src/host/search.ts'

test('domain lists accept newlines, trim, normalize and deduplicate hostnames', () => {
  assert.deepEqual(parseDomainLines(' NASA.gov\r\n\r\nnasa.gov\nscience.nasa.gov '), ['nasa.gov', 'science.nasa.gov'])
  assert.deepEqual(parseDomainLines('\n \n'), [])
  assert.deepEqual(parseDomainLines('пример.рф'), ['xn--e1afmkfd.xn--p1ai'])
  for (const invalid of ['https://nasa.gov', 'nasa.gov/images', '*.nasa.gov', 'nasa.gov:443', 'nasa.gov?x', 'nasa.gov esa.int']) {
    assert.throws(() => parseDomainLines(invalid), /домен/)
  }
  assert.throws(() => parseDomainLines(Array.from({ length: 101 }, (_, n) => `site${n}.example`).join('\n')), /100/)
})

test('country and bundled skill use stable wire values', () => {
  assert.equal(parseSearchCountry(' gb '), 'GB')
  assert.equal(parseSearchCountry(''), '')
  assert.throws(() => parseSearchCountry('GBR'), /страны/)
  assert.deepEqual(parseSearchSkill('---\nname: codex-web-search\ndescription: Search the web\n---\nUse citations.'), {
    name: 'codex-web-search', description: 'Search the web', content: 'Use citations.',
  })
  assert.throws(() => parseSearchSkill('---\nname: codex-images\ndescription: Wrong skill\n---\nInstructions.'), /codex-web-search/)
})

test('settings schema is stable across revisions and publishes only ordinary form fields', () => {
  const first = JSON.stringify(Config.toJSON())
  assert.equal(JSON.stringify(Config.toJSON()), first)
  assert.deepEqual(Object.keys(Config()).sort(),
    ['allowed_domains', 'blocked_domains', 'mode', 'skillMarkdown'])
  assert.doesNotMatch(first, /"type":"transform"|"callback":/)
})

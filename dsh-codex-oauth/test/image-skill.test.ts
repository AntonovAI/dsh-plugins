import assert from 'node:assert/strict'
import test from 'node:test'
import { parseImageSkill } from '../src/host/image-skill-content.ts'
import { Config } from '../src/host/images.ts'

test('the skill setting publishes a browser schema without an executable validator', () => {
  const field = Config.dict?.skillMarkdown
  assert.ok(field)
  const schema = JSON.stringify(field.toJSON())
  assert.match(schema, /"type":"string"/)
  assert.doesNotMatch(schema, /"type":"transform"|"callback":/)
})

const markdown = '---\nname: codex-images\ndescription: Мой навык\n---\n\n# Мои правила\n'

test('image skill accepts edited Markdown, including Windows line endings', () => {
  const expected = { name: 'codex-images', description: 'Мой навык', content: '# Мои правила' }
  assert.deepEqual(parseImageSkill(markdown), expected)
  assert.deepEqual(parseImageSkill(markdown.replaceAll('\n', '\r\n')), expected)
  assert.deepEqual(parseImageSkill(markdown.replace('Мой навык', '"Мой навык" # комментарий')), expected)
  assert.deepEqual(parseImageSkill(markdown.replace('Мой навык', '>\n  Мой навык')), expected)
})

test('image skill rejects an invalid identity, empty description or empty instructions', () => {
  for (const invalid of [markdown.replace('codex-images', 'other'),
    markdown.replace('Мой навык', ' '), markdown.replace('Мой навык', '""'),
    markdown.replace('Мой навык', '# комментарий'), markdown.replace('# Мои правила', ''),
    ...['[', 'a: b', 'null', '[]', '"\\u0020"'].map(description => markdown.replace('Мой навык', description))]) {
    assert.throws(() => parseImageSkill(invalid), /codex-images/)
    assert.throws(() => Config({ skillMarkdown: invalid }), /codex-images/)
  }
})

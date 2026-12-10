import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { applyChanges, parseDocument, validateKey } from '../host/env-document.js';

const old = '2026-01-02T03:04:05.000Z';
const now = '2026-05-06T07:08:09.000Z';
const marker = (date) => `# dsh-env-setup:v1 updated-at=${date}`;
const set = (key, value) => ({ key, value });

test('preserves source and follows parseEnv', () => {
  const source = '\uFEFF# user\r\nEMPTY=\r\nQUOTED=" x # = "  # keep\r\n'
    + `export NAME='two\r\n${marker(old)}\r\nINJECTED=1\r\nlines'\r\n`
    + `${marker(old)}\r\nDUP=1\r\n# leave alone\r\nDUP=2`;
  const { rows, values } = parseDocument(source);
  assert.deepEqual(values, new Map(Object.entries(parseEnv(source))));
  assert.deepEqual(rows.map(({ key }) => key), ['EMPTY', 'QUOTED', 'NAME', 'DUP']);
  assert.equal(values.get('DUP'), '2');
  assert.deepEqual(rows.at(-1), { key: 'DUP', editable: false, updatedAt: null });
  assert.equal(rows[2].updatedAt, null);
  assert.equal(values.has('INJECTED'), false);
  const result = applyChanges(source, [set('QUOTED', 'y')], now);
  assert.equal(result.changed, true);
  assert.match(result.text, /QUOTED=.*  # keep\r\n/);
  assert.equal(result.text.replace(`${marker(now)}\r\n`, '').replace(/QUOTED=.*  # keep/, 'QUOTED=" x # = "  # keep'), source);
  assert.equal(parseDocument(result.text).values.get('QUOTED'), 'y');
});

test('rejects invalid batches and keeps timestamps for no-ops', () => {
  const source = `${marker(old)}\nA=one\n${marker(old)}\n\nB=two\n# user\nDUP=1\nDUP=2\n`;
  for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'no_proxy', 'all_proxy', 'hTtP_pRoXy', 'DEEPSEEK_BASE_URL', 'DEEPSEEK_SEARCH_BASE_URL', 'GIT_CONFIG_KEY_0', 'LD_OTHER']) validateKey(key);
  for (const key of ['NODE_OPTIONS', 'DSH_HOME', 'PATH', 'GIT_CONFIG_COUNT', 'XDG_DATA_HOME', 'BAD=KEY', 'deepseek_base_url', 'Deepseek_Search_Base_Url', 'dYlD_TEST', 'bash_func_test', 'SSL_CERT_DIR', 'node_extra_ca_certs', 'A\n', 'A\0']) {
    assert.throws(() => validateKey(key), { code: 'invalid-key' });
  }
  assert.throws(() => applyChanges(source, [set('A', 'one'), set('A', 'two')], now), { code: 'duplicate-key' });
  assert.throws(() => applyChanges(source, [set('DUP', '2')], now), { code: 'duplicate-key' });
  assert.throws(() => applyChanges('A="unclosed\nB=2\n', [set('A', 'other')], now), { code: 'unsafe-file' });
  assert.throws(() => applyChanges('A=  \nB=2\n', [set('A', 'other')], now), { code: 'unsafe-file' });
  assert.throws(() => applyChanges(source, [set('A', 'secret\0')], now), { code: 'invalid-value' });
  assert.throws(() => applyChanges('PATH=old\nA=x\n', [set('A', 'y')], now), { code: 'invalid-key', key: 'PATH' });
  assert.deepEqual(applyChanges(source, [set('A', 'one')], now), { text: source, changed: false });
  assert.equal(parseDocument(source).rows[0].updatedAt, old);
  assert.equal(parseDocument(source).rows[1].updatedAt, null);
  const result = applyChanges(source, [set('A', 'one'), set('B', '')], now);
  assert.deepEqual(parseDocument(result.text).rows.slice(0, 2).map(row => row.updatedAt), [old, now]);
  assert.equal(parseDocument(result.text).values.get('B'), '');
  assert.ok(result.text.includes(`${marker(old)}\n\n${marker(now)}\nB=`));
});

test('does not create keys or timestamps from a new multiline value', () => {
  const value = ` x # ' "\n${marker(old)}\nINJECTED=1\n`;
  const source = 'export A=old # note\r\nB=unchanged';
  const result = applyChanges(source, [set('A', value), set('NEW', 'literal\\n')], now);
  assert.deepEqual(parseDocument(result.text).values, new Map([['A', value], ['B', 'unchanged'], ['NEW', 'literal\\n']]));
  assert.ok(result.text.includes(' # note\r\nB=unchanged\r\n'));
  assert.deepEqual(parseDocument(result.text).rows.map(row => row.updatedAt), [now, null, now]);
  assert.throws(() => applyChanges(source, [set('A', ' "\'` # ')], now), { code: 'invalid-value' });
});

test('refuses keys implicated by inline assignment tails without blocking unrelated edits', () => {
  const source = `A="one" B=x\nC=3\n${marker(old)}\nB=last\n`;
  const { rows, values } = parseDocument(source);
  assert.deepEqual(values, new Map(Object.entries(parseEnv(source))));
  // Native object enumeration is not source order (even without an inline tail).
  assert.deepEqual(rows.map(row => row.key), ['A', 'C', 'B']);
  assert.deepEqual(rows[2], { key: 'B', editable: false, updatedAt: null });
  assert.throws(() => applyChanges(source, [set('B', 'new')], now), { code: 'unsafe-file' });
  assert.throws(() => applyChanges(source, [set('A', 'new')], now), { code: 'unsafe-file' });
  assert.equal(applyChanges(source, [set('C', 'new')], now).text,
    `A="one" B=x\n${marker(now)}\nC=new\n${marker(old)}\nB=last\n`);
  const comment = 'A="one" # B=x\nB=last\n';
  assert.equal(parseDocument(comment).rows[1].editable, true);
});

test('updates attached marker without normalizing its line ending', () => {
  const source = `${marker(old)}\nA=one\r\nB=two\r\n`;
  assert.equal(applyChanges(source, [set('A', 'new')], now).text, `${marker(now)}\nA=new\r\nB=two\r\n`);
});

test('retains the BOM and ambiguous declarations without guessing spans', () => {
  const source = '\uFEFFA=one\r\nB=old\r\n';
  assert.deepEqual(parseDocument(source).values, new Map(Object.entries(parseEnv(source))));
  assert.deepEqual(parseDocument(source).rows.map(row => row.key), ['\uFEFFA', 'B']);
  assert.equal(applyChanges(source, [set('B', 'new')], now).text, `\uFEFFA=one\r\n${marker(now)}\r\nB=new\r\n`);
  const ambiguous = 'A="unterminated\nB=ordinary\n';
  assert.equal(parseDocument(ambiguous).rows.find(row => row.key === 'A').editable, false);
  assert.deepEqual(parseDocument('2=two\n1=one\nB=first\n2=last').rows.map(row => row.key), ['2', '1', 'B']);
});


test('removes one complete declaration and its timestamp without losing user comments', () => {
  const source = `# note\r\n${marker(old)}\r\nA='first\r\nsecond' # keep\r\n${marker(old)}\r\nB=two\r\n`;
  const result = applyChanges(source, [{ key: 'A', remove: true }, set('C', '')], now);
  assert.equal(result.text, `# note\r\n # keep\r\n${marker(old)}\r\nB=two\r\n${marker(now)}\r\nC=\r\n`);
  assert.deepEqual({ ...parseEnv(result.text) }, { B: 'two', C: '' });
  assert.equal(applyChanges('A=last', [{ key: 'A', remove: true }], now).text, '');
});

test('keeps an inline comment after a carriage return on a removed row', () => {
  const source = 'A="one"\r # keep\nB=two\n';
  const result = applyChanges(source, [{ key: 'A', remove: true }], now);
  assert.equal(result.text, '\r # keep\nB=two\n');
  assert.deepEqual({ ...parseEnv(result.text) }, { B: 'two' });
});

test('removing a row cannot attach an orphaned timestamp to the next key', () => {
  const source = `${marker(old)}\r\n${marker(now)}\r\nA=one\r\nB=two\r\n`;
  const result = applyChanges(source, [{ key: 'A', remove: true }], now);
  assert.equal(result.text, `${marker(old)}\r\n\r\nB=two\r\n`);
  assert.deepEqual(parseDocument(result.text).rows, [{ key: 'B', updatedAt: null, editable: true }]);
});

test('rejects duplicate, missing, and contradictory deletions', () => {
  const remove = key => ({ key, remove: true });
  assert.throws(() => applyChanges('A=one\nA=two\n', [remove('A')], now), { code: 'duplicate-key' });
  assert.throws(() => applyChanges('A=one\n', [remove('B')], now), { code: 'not-found' });
  assert.throws(() => applyChanges('A=one\n', [remove('A'), set('A', 'two')], now), { code: 'duplicate-key' });
});

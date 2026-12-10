import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { apiPath, fastPath, modelsPath, packageName, quotaPath, route, searchComponent } from '../src/shared/contract.ts'

export async function verifyInstalled(request) {
  const home = await request('/')
  assert.equal(home.status, 200)
  const html = await home.text()
  assert.ok(html.includes(packageName), 'Codex OAuth client module missing')
  assert.ok(!html.includes('dsh-provider-signin'), 'Retired sign-in module is still loaded')
  assert.equal((await request('/provider-signin/api/flows')).status, 404, 'Retired sign-in API is still available')
  const installed = await request(apiPath)
  assert.equal(installed.status, 200)
  assert.equal(typeof (await installed.json()).signedIn, 'boolean')
  const blocked = await request(apiPath, { authenticated: false })
  assert.equal(blocked.status, 401)
  assert.equal((await request(apiPath, { headers: { Origin: 'https://foreign.invalid' } })).status, 403)
  assert.equal((await request(modelsPath, { authenticated: false })).status, 401)
  assert.equal((await request(modelsPath, { headers: { Origin: 'https://foreign.invalid' } })).status, 403)
  const quota = await request(quotaPath, { authenticated: false })
  assert.equal(quota.status, 401)
  assert.equal((await request(fastPath, { authenticated: false })).status, 401)
  assert.equal((await request(fastPath, { headers: { Origin: 'https://foreign.invalid' } })).status, 403)
  assert.equal((await request(fastPath)).status, 400)
}

export default async function ({ request, rpc }) {
  const bundle = async () => (await rpc('pluginManager/listBundles', {})).find(entry => entry.name === packageName)
  const initial = await bundle()
  assert.equal(initial, undefined)
  assert.equal((await request(apiPath)).status, 404)
  const result = await rpc('pluginManager/installBundle', {
    spec: '/opt/harness/bundles/dsh-codex-oauth.tgz',
    options: { enabled: false, requestId: randomUUID() },
  }, 120_000)
  assert.equal(result.application, 'applied')
  const installed = await bundle()
  assert.equal(installed?.installed, true)
  assert.equal(installed?.removable, true)
  assert.equal(installed?.enabled, false)
  assert.equal((await request(apiPath)).status, 404)

  async function setEnabled(enabled) {
    const result = await rpc('pluginManager/setBundleEnabled', { name: packageName, enabled })
    assert.equal(result.application, 'applied')
    assert.equal((await bundle()).enabled, enabled)
  }
  await setEnabled(true)
  await verifyInstalled(request)
  const providers = await rpc('llm/listProviders', {})
  assert.ok(providers.some(provider => provider.id === route), 'Codex OAuth model route is missing')
  assert.deepEqual(await (await request(quotaPath)).json(), { windows: [] })
  const quota = (await bundle()).rows.find(row => row.rowId === 'codex-oauth-quota')
  assert.ok(quota?.entryId)
  await rpc('pluginManager/setPluginEnabled', { id: quota.entryId, enabled: false })
  assert.equal((await request(quotaPath)).status, 404)
  assert.equal((await request(apiPath)).status, 200)
  assert.equal((await request(fastPath)).status, 400)
  await rpc('pluginManager/setPluginEnabled', { id: quota.entryId, enabled: true })
  assert.deepEqual(await (await request(quotaPath)).json(), { windows: [] })
  const search = (await bundle()).rows.find(row => row.rowId === searchComponent)
  assert.ok(search?.entryId)
  const settings = async id => (await rpc('settings/describe', {})).namespaces.find(entry => entry.ns === id)
  const form = await settings(searchComponent)
  assert.equal(form?.value.mode, 'cached')
  for (const key of ['execution', 'country', 'city', 'search_context_size']) assert.equal(Object.hasOwn(form.value, key), false)
  assert.equal(form?.autoGenerate, false)
  assert.match(form?.value.skillMarkdown, /name: codex-web-search/)
  await rpc('settings/mutate', { ns: form.ns, expectedRevision: form.revision,
    ops: [{ op: 'set', path: ['allowed_domains'], value: 'NASA.gov' }] })
  await rpc('pluginManager/setPluginEnabled', { id: search.entryId, enabled: false })
  assert.equal(await settings(searchComponent), undefined)
  assert.equal(typeof (await settings('codex-oauth-images'))?.value.skillMarkdown, 'string')
  assert.equal((await request(apiPath)).status, 200)
  await rpc('pluginManager/setPluginEnabled', { id: search.entryId, enabled: true })
  assert.equal((await settings(searchComponent))?.value.allowed_domains, 'nasa.gov')
  assert.equal((await request(apiPath, { method: 'POST', headers: {
    'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site',
  } })).status, 403)

  await setEnabled(false)
  assert.equal((await request(apiPath)).status, 404)
  const removed = await rpc('pluginManager/removeBundle', { name: packageName }, 120_000)
  assert.equal(removed.application, 'applied')
  assert.equal(await bundle(), undefined)
}

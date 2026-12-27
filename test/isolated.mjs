// Explicit integration test for an unsigned local ZIP and a disposable debug workspace.
// No connection credentials, browser flow, models, CRM requests or existing user profile.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const { AIDES_COMPONENT_CLI: cli, AIDES_DEBUG_SERVER: server } = process.env
const zip = process.argv[2]
assert(zip && isAbsolute(cli) && isAbsolute(server))
const { manageRequest, checkInstallation, planWidgetPlacement, checkWidgetPlacement } =
  await import(new URL('./lib/isolated.mts', pathToFileURL(cli)))
const run = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args]))
assert.equal(run('verify', zip, zip + '.sha256').ok, true)
const { manifest, hostRequirements } = run('inspect', zip)
assert.equal(manifest.id, 'hubspot')
assert.deepEqual(hostRequirements, { service: 1, ecosystemServices: 2, serviceGroups: 1, widgetPresentation: 1 })

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
await once(listener, 'close')
const home = realpathSync(mkdtempSync(join(tmpdir(), 'hubspot-check-')))
const data = join(home, 'workspace')
const env = {
  PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home, TMPDIR: home,
  AIDES_DATA_DIR: data, AIDES_TEST_COMPONENT_ROOT: data, AIDES_MODEL_CACHE_DIR: join(home, 'models'),
  AIDES_HOST: '127.0.0.1', AIDES_PORT: String(port)
}
const child = spawn(server, ['serve'], { cwd: home, env, stdio: 'ignore' })
const stopped = once(child, 'exit').catch(() => {})
const interrupt = () => child.kill('SIGTERM')
process.once('SIGINT', interrupt)
process.once('SIGTERM', interrupt)
let token
async function call(route, body, denied = false) {
  const reply = await fetch('http://127.0.0.1:' + port + '/api/v1/' + route, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const context = [route, body?.action, reply.status].join(' ')
  if (denied) {
    assert.ok([400, 403, 409, 422].includes(reply.status), context)
    return reply.status
  }
  assert.ok(reply.ok, context)
  return reply.json()
}

try {
  for (let i = 0; ; i++) {
    assert(i < 100 && child.pid && child.exitCode === null && child.signalCode === null)
    if (await call('health').then(v => v.status === 'ok', () => false)) break
    await delay(100)
  }
  const code = execFileSync(server, ['invite'], { env, cwd: home, encoding: 'utf8' }).trim()
  token = (await call('pair', { name: 'HubSpot offline test', code })).token
  assert(token)
  const area = randomUUID().toUpperCase()
  await call('areas', { name: 'Synthetic planning', icon: 'book', id: area })
  const api = (action, fields, denied) =>
    call('components/manage', manageRequest(action, fields, hostRequirements), denied)
  const catalog = () => api('catalog', { area, localeCapability: 3 })
  const change = async (action, fields, denied) => api(action, { revision: (await catalog()).revision, ...fields }, denied)
  const initial = await catalog()
  const { workspaceID } = initial
  assert.equal(initial.installations.length, 0)
  const install = manageRequest('install', { revision: initial.revision, zip: readFileSync(zip).toString('base64') }, hostRequirements)
  const legacy = structuredClone(install)
  delete legacy.hostCapabilities.serviceGroups
  const incompatible = await call('components/manage', legacy, true)
  assert.equal((await catalog()).installations.length, 0)
  const { installation, generation } = await call('components/manage', install)
  checkInstallation(await catalog(), hostRequirements, installation, generation)
  const membership = { area, installation, generation, workspaceID }
  await change('join', membership)
  const entry = 'hubspot'
  const [installed] = (await catalog()).installations
  const load = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url)))
  const {size, widgetPresentation} = load('widgets/hubspot.json')
  assert.deepEqual(installed.widgetTemplates?.hubspot, {size, widgetPresentation})
  const oldCatalog = structuredClone(manageRequest('catalog', { area, localeCapability: 3 }, hostRequirements))
  delete oldCatalog.hostCapabilities.widgetPresentation
  const [oldClient] = (await call('components/manage', oldCatalog)).installations
  assert.equal(oldClient.widgetTemplates, undefined)
  assert.deepEqual(installed.languages, ['en', 'zh-Hans'])
  for (const tag of installed.languages) {
    const dict = load('locales/' + tag + '.json')
    const delivered = installed.locales[tag]
    for (const key of ['component.name', 'connector.hubspot.resourceHint', 'connector.hubspot.name',
      'view.hubspot.name', 'skill.hubspot.name', 'widget.hubspot.name']) {
      assert.equal(delivered[key], dict[key], tag + ' ' + key)
    }
    assert.ok(delivered['connector.hubspot.resourceHint'].includes('12345'))
    for (const row of widgetPresentation.sample.rows) {
      for (const ref of Object.values(row)) {
        const key = ref.slice(6)
        assert.ok(dict[key])
        assert.equal(delivered[key], dict[key])
        assert.equal(oldClient.locales[tag][key], undefined)
      }
    }
    assert.equal(delivered['page.intro'], undefined)
    assert.equal(delivered['tile.coverage'], undefined)
  }
  const operations = ['activities','contacts','deals','due','followup','pipelines','stages','tasks']
  const consent = installed.connectors.hubspot.purposeUses
  assert.deepEqual(Object.keys(consent).sort(), operations)
  for (const uses of Object.values(consent)) assert.deepEqual(uses, ['display'])
  const auth = await api('oauthProfiles', { workspaceID, installation, entry })
  assert.ok(['missingReview', 'untrustedComponent', 'unregistered'].includes(auth.availability), auth.availability)
  assert.ok(!auth.profiles.some(p => p.declaration === entry || p.origin === 'https://mcp.hubspot.com'))
  assert.equal(auth.manualScopes?.length ?? 0, 0)
  const binding = { area, installation, kind: 'connector', entry, enabled: true,
    operations, resources: ['12345'], dataPurposes: ['display'] }
  const unknownAccount = await change('bind', { binding: { ...binding, connection: randomUUID().toUpperCase() } }, true)
  assert.equal(unknownAccount, 403)
  assert.equal((await catalog()).bindings.length, 0)
  await change('bind', { binding })
  const [connector] = (await catalog()).bindings
  assert.equal(connector.kind, 'connector')
  assert.ok(!connector.connection)
  console.log({ id: entry, incompatible, unknownAccount, availability: auth.availability, displayOnly: operations.length })
  const fixtures = JSON.parse(readFileSync(new URL('fixtures/contracts.json',import.meta.url)))
  for (const kind of ['view', 'widget']) {
    const widget = kind === 'widget'
    const configuration = widget ? {resource:'12345'} : undefined
    const content = load(kind + 's/hubspot.json')
    await change('bind', { binding: { area, installation, kind, entry, enabled:true,
      connector:connector.id, configuration } })
    let active = await catalog()
    const pageBinding = active.bindings.find(row => row.kind === kind)
    const scope = { area, binding:pageBinding.id, version:pageBinding.version, presentationVersion:4 }
    if (widget) {
      const request = planWidgetPlacement(active, pageBinding, randomUUID().toUpperCase())
      if (request) {
        const hidden = await api('page', scope, true)
        assert.equal(hidden, 403)
        const receipt = await api('widgetLayout', request)
        active = await catalog()
        checkWidgetPlacement(active, request, receipt)
        console.log({ hidden, placementVerified: true })
      }
    }
    const { widgetPresentation: preview, ...livePage } = content
    assert.deepEqual(preview, widget ? widgetPresentation : undefined)
    assert.deepEqual((await api('page', scope)).page, livePage)
    const localized = active.installations[0]
    const key = widget ? 'tile.coverage' : 'page.intro'
    for (const tag of installed.languages) {
      const dict = load('locales/' + tag + '.json')
      assert.equal(localized.locales[tag][key], dict[key])
    }
    const requests = widget ? content.dataSources : content.actions
    for (const {id, operation} of requests) {
      const {input} = fixtures.find(c => c.operation === operation && c.caller === kind && c.expect === 'accept')
      const denied = await api('invoke', { ...scope, source:id, operation, ...(widget ? {readOnly:true} : {}),
        input, requestID:randomUUID(), timeZone:'UTC', locale:widget ? 'zh-Hans' : 'en' }, true)
      assert.equal(denied, 403)
    }
    await change('remove', { binding:pageBinding.id })
    const removed = await api('page', scope, true)
    assert.equal(removed, 403)
    const after = await catalog()
    for (const lang of installed.languages) assert.equal(after.installations[0].locales[lang][key], undefined)
    console.log({kind, languages:installed.languages, unconnectedDenied:requests.length, removed})
  }
  await change('remove', { binding: connector.id })
  await change('bind', { binding: {area,installation,kind:'skill',entry,enabled:true} })
  assert.deepEqual((await catalog()).bindings.map(row => row.kind), ['skill'])
  console.log({offlineSkill:true})
  await change('leave', membership)
  await change('uninstall', { installation })
  const final = await catalog()
  assert.equal(final.installations.length, 0)
  assert.equal(final.bindings.length, 0)
  console.log({ uninstalled: true, bindings: 0 })
} finally {
  if (child.exitCode === null && child.signalCode === null && child.pid) {
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
    await stopped
    clearTimeout(timer)
  }
  rmSync(home, { recursive: true, force: true })
}

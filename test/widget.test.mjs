import { test } from 'node:test'
import assert from 'node:assert/strict'
import widget from '../component/widgets/hubspot.json' with { type: 'json' }
import crm from '../component/connectors/hubspot.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }
import en from '../component/locales/en.json' with { type: 'json' }
import zh from '../component/locales/zh-Hans.json' with { type: 'json' }

const [source] = widget.dataSources
const due = crm.operations.find(op => op.id === source.operation)

test('Only the native card can show a result and its link returns to HubSpot', () => {
  // A generic layout cannot enforce the shorter of the grant and the
  // foreground receipt deadlines. It may only explain how to recover.
  assert.deepEqual(Object.keys(widget).sort(), [
    'accessibility', 'configuration', 'dataSources', 'emptyState', 'errorState',
    'layout', 'presentationVersion', 'size', 'target', 'title', 'widgetPresentation'
  ])
  assert.equal(widget.presentationVersion, 4)
  assert.equal(widget.title, '@l10n:widget.hubspot.name')
  assert.equal(widget.target, 'hubspot')
  assert.deepEqual(widget.layout, [
    { type: 'text', text: '@l10n:tile.coverage' },
    { type: 'text', text: '@l10n:tile.upgrade' }
  ])
  for (const label of [widget.accessibility, widget.emptyState, widget.errorState]) {
    assert.match(label, /^@l10n:tile\.[a-zA-Z]+$/)
  }
})

test('All sizes preview a static due count with localized time and coverage on wider cards', () => {
  assert.equal(widget.size, 'medium')
  const { version, variants, sample } = widget.widgetPresentation
  assert.equal(version, 1)
  assert.deepEqual(variants, {small:{maxRows:1}, medium:{maxRows:3}, large:{maxRows:6}})
  for (const [locale, expected] of [
    [en, [['Tasks due', '7'], ['Checked', '09:45 UTC'], ['Coverage', 'Complete']]],
    [zh, [['到期任务', '7 项'], ['查询时间', '09:45 UTC'], ['数据范围', '完整']]]
  ]) {
    const rows = sample.rows.map(row => {
      assert.deepEqual(Object.keys(row).sort(), ['title', 'value'])
      return [row.title, row.value].map(ref => {
        assert.match(ref, /^@l10n:tile\.sample\.[a-z]+$/)
        return locale[ref.slice(6)]
      })
    })
    assert.deepEqual(rows, expected)
  }
})

test('The widget may read the due receipt and no other CRM operation', () => {
  assert.deepEqual(widget.dataSources, [
    { id: 'due', operation: 'due', input: { resource: '$state.resource' } }
  ])
  assert.deepEqual(crm.operations.filter(op => op.availability.includes('widget')), [due])
  assert.deepEqual(due.availability, ['view', 'widget'])
  assert.equal(due.connection, 'hubspot')
  assert.deepEqual(due.execution, {
    adapter: 'host', version: 1, capability: 'service', action: 'read', profile: { id: 'hubspot' }
  })
  assert.deepEqual(due.resources, ['portal'])
  assert.deepEqual(due.effects, ['read', 'outbound'])
})

test('Only the explicitly configured portal may be passed, with no defaults or hidden inputs', () => {
  const config = widget.configuration
  const { title, description, ...resource } = config.properties.resource
  assert.equal(title, '@l10n:tile.portal')
  assert.equal(description, '@l10n:tile.portalHint')
  assert.deepEqual(resource, { type: 'string', format: 'resource', minLength: 1, maxLength: 19 })
  assert.deepEqual({ ...config, properties: { ...config.properties, resource } }, due.input)
  assert.deepEqual(config.required, ['resource'])
  assert.deepEqual(Object.keys(config.properties), ['resource'])
  assert.equal(config.additionalProperties, false)
})

test('A verified zero, a lower bound and a missing count stay distinct', () => {
  const samples = fixtures.filter(row => row.connector === due.connection &&
    row.operation === due.id && row.caller === 'widget' && row.expect === 'accept' && row.output)
  const observed = new Map()
  for (const { input, output } of samples) {
    const { items, summary, ...header } = output
    assert.deepEqual(summary, [header])
    assert.deepEqual(header, {
      source: 'HubSpot', resource: input.resource, asOf: header.asOf, page: 1, status: output.status
    })
    assert.equal(new Date(header.asOf).toISOString(), header.asOf.replace(/Z$/, '.000Z'))
    if (['login', 'unknown'].includes(header.status)) {
      assert.deepEqual(items, [])
    } else {
      assert.ok(['ok', 'partial'].includes(header.status))
      const count = items[0].count
      assert.deepEqual(items, [{ count }])
      assert.ok(Number.isInteger(count) && count >= 0 && count <= 100)
    }
    const values = observed.get(header.status) ?? new Set()
    values.add(items[0]?.count)
    observed.set(header.status, values)
  }
  assert.ok(observed.get('ok')?.has(0))
  assert.ok(observed.get('ok')?.has(100))
  assert.ok(observed.get('partial')?.has(100))
  for (const state of ['login', 'unknown']) {
    assert.deepEqual(observed.get(state), new Set([undefined]))
  }
})

test('The receipt cannot carry a second task, a title or an invalid count', () => {
  const { items } = due.output.properties
  assert.equal(items.maxItems, 1)
  assert.deepEqual(items.items, {
    type: 'object', additionalProperties: false, required: ['count'],
    properties: { count: { type: 'integer', minimum: 0, maximum: 100 } }
  })
  const denied = fixtures.filter(row => row.connector === due.connection &&
    row.operation === due.id && row.caller === 'widget' && row.expect === 'deny' && row.output)
  const payloads = denied.map(row => row.output.items)
  assert.ok(payloads.some(rows => rows.length > 1))
  assert.ok(payloads.some(rows => rows.some(row => 'title' in row)))
  for (const count of [-1, 101, 0.5]) {
    assert.ok(payloads.some(rows => rows[0]?.count === count))
  }
})

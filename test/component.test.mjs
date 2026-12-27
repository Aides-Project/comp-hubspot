import { test } from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../component/component.json' with { type: 'json' }
import connector from '../component/connectors/hubspot.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const projection = {
  pipelines: ['id title', 100],
  stages: ['id title pipeline', 100],
  deals: ['id title pipeline stage stageTitle url owner close updated', 20],
  contacts: ['id title url', 20],
  activities: ['id kind at', 12],
  tasks: ['id state owner due', 20],
  followup: ['id title pipeline stage stageTitle url owner close updated followup', 4],
  due: ['count', 1]
}

test('One host-managed portal and a fixed official identity', () => {
  assert.equal(manifest.id, 'hubspot')
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.minAidesVersion, '0.8.6')
  assert.deepEqual(manifest.connectors, [{id:'hubspot', name:'HubSpot CRM', entry:'connectors/hubspot.json'}])
  assert.deepEqual(Object.keys(connector).sort(), ['connections','operations','resources'])
  assert.deepEqual(connector.connections, [{id:'hubspot', origin:'https://mcp.hubspot.com'}])
  assert.deepEqual(connector.resources, [{id:'portal', type:'resource'}])
  assert.deepEqual(connector.operations.map(op => op.id).sort(), Object.keys(projection).sort())
})

function closed(shape) {
  if (shape.type === 'object') {
    assert.equal(shape.additionalProperties, false)
    for (const field of Object.values(shape.properties)) closed(field)
  } else if (shape.type === 'array') {
    assert.ok(shape.maxItems > 0 && shape.maxItems <= 100)
    closed(shape.items)
  }
}

for (const op of connector.operations) {
  test(op.id + ' requires foreground display or a count-only widget receipt', () => {
    assert.equal(op.connection, 'hubspot')
    assert.deepEqual(op.resources, ['portal'])
    assert.deepEqual(op.execution, {adapter:'host', version:1, capability:'service', action:'read', profile:{id:'hubspot'}})
    assert.deepEqual(op.effects, ['read','outbound'])
    assert.deepEqual(op.availability, op.id === 'due' ? ['view','widget'] : ['view'])
    const cases = fixtures.filter(c => c.connector === 'hubspot' && c.operation === op.id)
    for (const caller of ['view','widget','agent','automation']) {
      const expected = op.availability.includes(caller) ? 'accept' : 'deny'
      assert.ok(cases.some(c => c.caller === caller && c.expect === expected))
    }
    assert.ok(cases.some(c => c.expect === 'deny' && c.input.tool))
    assert.ok(cases.some(c => c.expect === 'deny' && c.output))
  })

  test(op.id + ' exposes only bounded CRM fields and requires the selected portal', () => {
    closed(op.input)
    closed(op.output)
    assert.ok(op.input.required.includes('resource'))
    assert.equal(op.input.properties.resource.format, 'resource')
    assert.equal(op.input.properties.resource.maxLength, 19)
    assert.ok(Object.keys(op.input.properties).every(key =>
      ['resource','pipeline','stage','deal','owner','start','end','page'].includes(key)))
    const {items, summary} = op.output.properties
    const [fields, limit] = projection[op.id]
    assert.equal(items.maxItems, limit)
    assert.deepEqual(Object.keys(items.items.properties).sort(), fields.split(' ').sort())
    const {items: ignored, summary: meta, ...header} = op.output.properties
    assert.deepEqual(Object.keys(header).sort(), ['asOf','end','next','page','resource','source','start','status'])
    assert.deepEqual(summary.items.properties, header)
    assert.equal(summary.maxItems, 1)
    assert.deepEqual(header.source.enum, ['HubSpot'])
    assert.deepEqual(header.status.enum, op.id === 'due'
      ? ['ok','empty','partial','unknown','login']
      : ['ok','empty','partial','unknown'])
    if (op.id === 'followup') assert.deepEqual(items.items.properties.followup.enum, ['review','unknown'])
    if (op.id === 'due') {
      assert.deepEqual(Object.keys(op.input.properties), ['resource'])
      assert.deepEqual(items.items.properties.count, {type:'integer', minimum:0, maximum:100})
    }
  })
}

test('Accepted receipts match the native UTC week, page number and coverage summary', () => {
  const day = 86400000
  const isoDate = time => new Date(time).toISOString().slice(0, 10)
  const decisions = new Set()
  for (const {operation, input, expect, output} of fixtures) {
    if (!output || expect !== 'accept') continue
    const {items, summary, ...meta} = output
    assert.deepEqual(summary, [meta])
    assert.equal(meta.page, input.page ?? 1)
    assert.equal(meta.resource, input.resource)
    if (meta.page > 1 || meta.next) assert.equal(meta.status, 'partial')
    if (operation !== 'followup') continue
    const utc = new Date(meta.asOf)
    const monday = utc.getTime() - ((utc.getUTCDay() + 6) % 7) * day
    assert.equal(meta.start, isoDate(monday))
    assert.equal(meta.end, isoDate(monday + 6 * day))
    for (const item of items) {
      const close = isoDate(item.close)
      assert.ok(meta.start <= close && close <= meta.end)
      if (item.followup === 'unknown') assert.equal(meta.status, 'partial')
      decisions.add(item.followup)
    }
  }
  assert.deepEqual(decisions, new Set(['review','unknown']))
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import widget from '../component/widgets/hubspot.json' with { type: 'json' }
import crm from '../component/connector/hubspot.json' with { type: 'json' }

const [source] = widget.dataSources
const due = crm.operations.find(op => op.id === source.operation)

test('Only the native card can show a result and its link returns to HubSpot', () => {
  // A generic layout cannot enforce the shorter of the grant and the
  // foreground receipt deadlines. It may only explain how to recover.
  assert.deepEqual(Object.keys(widget).sort(), [
    'accessibility', 'configuration', 'dataSources', 'emptyState', 'errorState',
    'layout', 'presentationVersion', 'target', 'title'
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

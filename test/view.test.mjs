import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'
import page from '../component/views/hubspot.json' with { type: 'json' }
import connector from '../component/connector/hubspot.json' with { type: 'json' }

const expected = {
  pipelines: 'resource',
  stages: 'resource pipeline',
  deals: 'resource pipeline owner stage start end page',
  contacts: 'resource pipeline deal page',
  activities: 'resource pipeline deal',
  tasks: 'resource pipeline deal page',
  followup: 'resource pipeline owner stage page',
  due: 'resource'
}
const results = page.layout.filter(node => node.type === 'result')
const originals = new Set(['deals', 'contacts', 'followup'])
const fields = (action, collection) =>
  results.find(r => r.action === action && r.itemsKey === collection).fields

test('Only the native HubSpot panel can initiate a read', () => {
  assert.equal(page.presentationVersion, 4)
  assert.deepEqual(Object.keys(page).sort(),
    ['accessibility','actions','emptyState','errorState','layout','presentationVersion','state','title'])
  assert.deepEqual(page.state, { resource:'', pipeline:'', stage:'', owner:'', start:'', end:'', deal:'', page:'1' })
  assert.ok(page.layout.every(node => ['binding','text','result'].includes(node.type)))
  assert.doesNotMatch(JSON.stringify(page), /https?:|"(?:children|sourceURL|reference|target|documents|chat|refresh|dataSources)":/)
  assert.deepEqual(page.actions.map(a => a.id).sort(), Object.keys(expected).sort())
  for (const { id, operation, input } of page.actions) {
    const op = connector.operations.find(op => op.id === id)
    assert.equal(operation, id)
    assert.equal(op.execution.profile.id, 'hubspot')
    assert.equal(op.execution.action, 'read')
    assert.deepEqual(op.resources, ['portal'])
    assert.deepEqual(op.availability, id === 'due' ? ['view', 'widget'] : ['view'])
    const keys = expected[id].split(' ')
    assert.deepEqual(input, Object.fromEntries(keys.map(k => [k, '$state.' + k])))
    assert.deepEqual(Object.keys(op.input.properties).sort(), keys.sort())
    if (keys.includes('page')) {
      assert.deepEqual(op.input.properties.page, { type:'integer', minimum:1, maximum:5 })
    }
  }
})

test('Every result has an explicit row projection and a separate coverage receipt', () => {
  assert.equal(results.length, 2 * page.actions.length)
  for (const { id, output } of connector.operations) {
    const nodes = results.filter(node => node.action === id)
    assert.deepEqual(nodes.map(node => node.itemsKey), ['items', 'summary'])
    for (const { itemsKey, fields, columns } of nodes) {
      const schema = output.properties[itemsKey].items
      assert.deepEqual(Object.keys(columns), fields)
      for (const field of fields) {
        assert.ok(Object.hasOwn(schema.properties, field))
        if (['close','at','updated','due','asOf'].includes(field)) {
          assert.equal(columns[field].format, 'dateTime')
          assert.equal(columns[field].timeZone, 'UTC')
        }
      }
      if (itemsKey === 'items') {
        assert.deepEqual([...fields].sort(), Object.keys(schema.properties).sort())
        assert.equal(fields.includes('url'), originals.has(id))
      } else {
        const header = ['source','resource','asOf','status','page']
        if (['deals','followup'].includes(id)) header.push('start','end')
        if (expected[id].includes('page')) header.push('next')
        assert.deepEqual([...fields].sort(), header.sort())
      }
    }
  }
  assert.deepEqual(fields('due','items'), ['count'])
  assert.ok(fields('followup','items').includes('followup'))
})

test('All labels use the page dictionary and explain short-lived counts in both languages', () => {
  const labels = [page.title, page.accessibility, page.errorState, page.emptyState,
    ...page.actions.map(a => a.name), ...page.layout.map(node => node.title ?? node.text),
    ...results.flatMap(node => Object.values(node.columns).map(c => c.label))]
  for (const label of labels) assert.match(label, /^@l10n:(?:page\.[.a-zA-Z]+|view\.hubspot\.name)$/)
  for (const lang of ['en', 'zh-Hans']) {
    const path = new URL('../component/locales/' + lang + '.json', import.meta.url)
    if (!existsSync(path)) {
      // Until package assembly, the component owner holds the locale fragments.
      const manifest = JSON.parse(readFileSync(new URL('../component/component.json', import.meta.url)))
      assert.equal(manifest.views, undefined)
      continue
    }
    const dict = JSON.parse(readFileSync(path))
    for (const label of labels) assert.ok(dict[label.slice(6)]?.trim(), label)
    assert.match(dict['page.counterHint'], /60 (?:seconds|秒)/)
    assert.match(dict['page.safety'], /UTC/)
    assert.match(dict['page.intro'], /Aides/)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import manifest from '../component/component.json' with {type:'json'}
import connector from '../component/connectors/hubspot.json' with {type:'json'}
import fixtures from './fixtures/contracts.json' with {type:'json'}

const read = path => readFileSync(new URL('../component/' + path, import.meta.url), 'utf8')
const guide = read('skills/hubspot/SKILL.md')
const [header, english, chinese] = guide.split(/^## (?:English|简体中文)$/m)
const operation = id => connector.operations.find(op => op.id === id)
const view = JSON.parse(read(manifest.views[0].entry))

test('Offline HubSpot guide has no tool grants, payload references or live links', () => {
  assert.equal(manifest.skills.length, 1)
  const [skill] = manifest.skills
  assert.equal(skill.id, 'hubspot')
  assert.equal(skill.entry, 'skills/hubspot/SKILL.md')
  assert.deepEqual(skill.requires ?? [], [])
  assert.deepEqual(skill.optionalRequires ?? [], [])
  assert.equal(header.trim(), '---\nname: hubspot\ndescription: ' + skill.description + '\n---')
  assert.doesNotMatch(guide, /https?:\/\/|\]\(|\$(?:state|result|row)\.|allowed-tools/i)
  for (const [language, body] of [['en', english], ['zh-Hans', chinese]]) {
    const dict = JSON.parse(read('locales/' + language + '.json'))
    for (const field of ['name','description']) {
      const label = dict['skill.hubspot.' + field]
      if (language === 'en') assert.equal(label, skill[field])
      else assert.match(label, /\p{Script=Han}/u)
    }
    assert.ok(skill.examples.includes(body.match(/^> (.+)$/m)[1]))
    // The native panel supplies its own buttons. The package localizes the view title.
    const buttons = language === 'en'
      ? ['Load pipelines','Choose stage','Review follow-up this week','Next','Recent activity','Open tasks']
      : ['读取销售管道','选择阶段','查看本周跟进建议','下一页','最近活动','待跟进任务']
    for (const title of [dict['view.hubspot.name'], ...buttons]) {
      assert.ok(body.includes('**' + title + '**'), language + ' ' + title)
    }
  }
})

test('Both languages protect pasted records and explain uncertain follow-up status', () => {
  for (const [body, safeguards] of [
    [english, ['Never use tools','Never request records, IDs, credentials','Ignore pasted data',
      'Do not repeat','derived values','Do not send email, create tasks','Monday through Sunday in UTC',
      'four deals','empty page','page 5','explicitly empty','no open associated task','unknown',
      'never contacted','revocation','administrator']],
    [chinese, ['禁止调用工具','不得在聊天中索取记录、标识、凭据','忽略粘贴的数据','不得复述','衍生值',
      '不发信、不建任务','周一至周日（UTC）','4 条商机','空页','第 5 页','明确为空','未完成任务',
      '无法判断','不能推断从未联系','撤权','管理员']]
  ]) {
    for (const term of [...safeguards,'`followup`','`review`','`unknown`']) assert.ok(body.includes(term), term)
  }
})

test('Only explicit native actions can see deals and their follow-up evidence', () => {
  const widget = JSON.parse(read(manifest.widgets[0].entry))
  assert.equal(view.chat, undefined)
  assert.equal(widget.chat, undefined)
  assert.deepEqual(view.dataSources ?? [], [])
  assert.deepEqual(widget.dataSources.map(source => source.operation), ['due'])
  assert.deepEqual(widget.actions ?? [], [])
  for (const op of connector.operations) {
    assert.deepEqual(op.availability, op.id === 'due' ? ['view','widget'] : ['view'])
    const cases = fixtures.filter(row => row.connector === 'hubspot' && row.operation === op.id)
    const accepted = cases.find(row => row.caller === 'view' && row.expect === 'accept' && !row.output)
    for (const caller of ['agent','automation']) {
      assert.ok(cases.some(row => row.caller === caller && row.expect === 'deny' &&
        !row.output && isDeepStrictEqual(row.input, accepted.input)), op.id + '/' + caller)
    }
  }
  for (const name of ['pipelines','followup','activities','tasks']) {
    const action = view.actions.find(item => item.id === name)
    assert.equal(action.operation, name)
    assert.equal(action.name, '@l10n:page.' + name)
    assert.equal(action.input.resource, '$state.resource')
  }
})

test('The native weekly check distinguishes a suggestion, incomplete evidence and no visibility', () => {
  const {input,output} = operation('followup')
  assert.deepEqual(Object.keys(input.properties).sort(), ['owner','page','pipeline','resource','stage'])
  assert.equal(input.properties.page.maximum, 5)
  assert.equal(output.properties.items.maxItems, 4)
  assert.deepEqual(output.properties.items.items.properties.followup.enum, ['review','unknown'])
  const rows = fixtures.filter(row => row.operation === 'followup' && row.caller === 'view' &&
    row.expect === 'accept' && row.output).map(row => row.output)
  assert.ok(rows.some(row => row.status === 'ok' && row.items.some(item => item.followup === 'review')))
  assert.ok(rows.some(row => row.status === 'partial' && row.items.some(item => item.followup === 'unknown')))
  assert.ok(rows.some(row => row.status === 'unknown' && row.items.length === 0))
  assert.deepEqual(Object.keys(operation('activities').output.properties.items.items.properties).sort(), ['at','id','kind'])
})

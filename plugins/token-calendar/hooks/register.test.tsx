import { expect, test } from 'claude-code/testing'

const ROW = { plugin: 'token-calendar', component: 'Placed', requestId: 'calendar', props: { id: 'calendar', plugin: 'token-calendar' } } as const
const today = new Date().toISOString().slice(0, 10)
const usage = { start: '2026-08-24', today, days: { [today]: 1000000, '2026-11-01': 4000000 } }

test('календарь и средние рисуются в строке ленты', async ($, on) => {
  on('process.run', () => ({ value: { exitCode: 0, stdout: JSON.stringify(usage), stderr: '' } }))
  on('ui.place', () => ({ value: { isPlaced: true } }))
  on('clock.every', () => ({ value: { id: 'c' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await new Promise(r => setTimeout(r, 200))
  const ui = await $.ui.mount({ ...ROW, surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: /Токены по дням/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /в день/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /в месяц/ })).toBeTruthy()
  await ui.unmount()
})

test('чужую строку мод не рисует', async ($, on) => {
  on('ui.render', ($, e) => { const { Text } = $.ui.resolve(e); return <Text>engine</Text> })
  const ui = await $.ui.mount({ ...ROW, props: { id: 'x', plugin: 'other' }, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeTruthy()
  await ui.unmount()
})

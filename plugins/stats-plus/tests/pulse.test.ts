import { expect, test } from 'claude-code/testing'

const SNAPSHOT = {
  generatedAt: Date.now(),
  sessions: 3,
  replies: 40,
  activeDays: 2,
  streak: 2,
  peakHour: 21,
  totals: { input: 100, output: 5000, cacheRead: 900000, cacheWrite: 20000 },
  costUSD: 12.5,
  todayCostUSD: 1.25,
  apiHours: 1.5,
  openHours: 9,
  byModel: [
    { model: 'claude-opus-5-5', costUSD: 12.5, input: 100, output: 5000, cacheRead: 900000, cacheWrite: 20000 },
  ],
  byDay: [
    { day: '2026-10-09', replies: 10, output: 1000, cacheRead: 100, costUSD: 4 },
    { day: '2026-10-10', replies: 30, output: 4000, cacheRead: 800, costUSD: 8.5 },
  ],
  byHour: Array(24).fill(0),
  byProject: [{ name: 'super-app', costUSD: 12.5, sessions: 3 }],
  topSessions: [
    { id: 'a', title: 'Super app', project: 'super-app', day: '2026-10-10', costUSD: 12.5, apiHours: 1.5, output: 5000 },
  ],
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`/pulse draws the snapshot on ${surface}`, async ($, on) => {
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('store.set', () => ({ value: undefined }))
    on('process.run', () => ({
      value: {
        exitCode: 0,
        stdout: JSON.stringify(SNAPSHOT),
        stderr: '',
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    }))

    await $.command.run({ command: 'pulse', args: '' })
    const ui = await $.ui.mount({
      plugin: 'stats-plus',
      surface,
      component: 'Pane',
      requestId: 'pulse',
      props: { title: 'Pulse', isFocused: true, bodyColumns: 80 },
    })

    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('Сессий 3')
    expect(drawn).toContain('$12')

    await ui.press({ key: 'tab-models' })
    expect(JSON.stringify(await ui.drawn())).toContain('claude-opus-5-5')
  })
}

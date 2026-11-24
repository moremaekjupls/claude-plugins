import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Usage } from '../types'

const usage = atom({ plugin: 'token-calendar', key: 'usage' } as const, null as never, {
  shape: 'usage-1',
})

const SHADES = ['#262626', '#404040', '#737373', '#d4d4d4', '#fafafa']
const WEEKDAYS = ['Пн', '', 'Ср', '', 'Пт', '', '']
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const DAY = 86400000

const fmt = (n: number) => {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`
  return String(Math.round(n))
}
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d)
}
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)

const level = (n: number, max: number) => {
  if (n <= 0) return 0
  const r = n / max
  return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.2 ? 2 : 1
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const refresh = async () => {
      const run = await $.process.run(
        ['python3', `${$.plugin.root}/scripts/usage.py`, '92'],
        { timeoutMs: 60000 },
      )
      if (run.exitCode !== 0) return
      const data = JSON.parse(run.stdout) as Usage
      await update($, usage, () => data as never)
    }
    void $.ui.place({ id: 'calendar' }).catch(() => {})
    void refresh().catch(() => {})
    $.clock.every(10 * 60 * 1000, () => refresh().catch(() => {}))

    return next(e)
  })

  on('ui.render', { component: 'Placed' }, async ($, e, next) => {
    if (e.props.plugin !== 'token-calendar') return next(e)
    const data = (await read($, usage)) as Usage | null
    if (data === null) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const t0 = parse(data.start)
    const t1 = parse(data.today)
    const firstDow = (new Date(t0).getUTCDay() + 6) % 7
    const gridStart = t0 - firstDow * DAY
    const weeks = Math.floor((t1 - gridStart) / DAY / 7) + 1

    const values = Object.values(data.days)
    const max = Math.max(1, ...values)
    const firstActive = Object.keys(data.days)
      .filter(k => (data.days[k] ?? 0) > 0)
      .sort()[0]
    const from = firstActive ? Math.max(t0, parse(firstActive)) : t0
    const span = Math.max(1, Math.round((t1 - from) / DAY) + 1)
    let total = 0
    for (const [k, v] of Object.entries(data.days)) if (parse(k) >= from) total += v
    const perDay = total / span

    const monthRow: string[] = []
    let lastMonth = -1
    for (let w = 0; w < weeks; w++) {
      const m = new Date(gridStart + w * 7 * DAY).getUTCMonth()
      monthRow.push(m !== lastMonth ? MONTHS[m]!.padEnd(3) : '   ')
      lastMonth = m
    }

    const rows: any[] = []
    for (let r = 0; r < 7; r++) {
      const cells: any[] = []
      for (let w = 0; w < weeks; w++) {
        const t = gridStart + (w * 7 + r) * DAY
        if (t < t0 || t > t1) {
          cells.push(<Text key={`${w}`}>{'    '}</Text>)
          continue
        }
        const lv = level(data.days[iso(t)] ?? 0, max)
        cells.push(
          <Text key={`${w}`} backgroundColor={SHADES[lv]!}>
            {'   '}
          </Text>,
        )
        cells.push(<Text key={`g${w}`}>{' '}</Text>)
      }
      rows.push(
        <Box key={`r${r}`}>
          <Text dimColor>{WEEKDAYS[r]!.padEnd(3)}</Text>
          {cells}
        </Box>,
      )
    }

    return (
      <Box flexDirection="column" paddingY={1}>
        <Text dimColor>Токены по дням, 3 месяца</Text>
        <Box>
          <Text dimColor>{'   '}{monthRow.map(m => m + ' ').join('')}</Text>
        </Box>
        {rows}
        <Box gap={1}>
          <Text dimColor>меньше</Text>
          {SHADES.map((c, i) => (
            <Text key={`l${i}`} backgroundColor={c}>{'   '}</Text>
          ))}
          <Text dimColor>больше (макс {fmt(max)} в день)</Text>
        </Box>
        <Box gap={3} marginTop={1}>
          <Text>
            <Text dimColor>в день </Text>
            {fmt(perDay)}
          </Text>
          <Text>
            <Text dimColor>в неделю </Text>
            {fmt(perDay * 7)}
          </Text>
          <Text>
            <Text dimColor>в месяц </Text>
            {fmt(perDay * 30.4)}
          </Text>
        </Box>
      </Box>
    )
  })
}

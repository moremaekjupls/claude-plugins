import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { DayRow, Snapshot, Tab } from '../types'

const PANE = 'pulse'
const STALE_MS = 5 * 60 * 1000

const snapshot = atom({ plugin: 'stats-plus', key: 'snapshot' } as const, null)
const tab = atom({ plugin: 'stats-plus', key: 'tab' } as const, 'overview')
const status = atom({ plugin: 'stats-plus', key: 'status' } as const, 'idle')

const TABS: { id: Tab; label: string; hotkey: string }[] = [
  { id: 'overview', label: 'Обзор', hotkey: '1' },
  { id: 'days', label: 'Дни', hotkey: '2' },
  { id: 'models', label: 'Модели', hotkey: '3' },
  { id: 'sessions', label: 'Сессии', hotkey: '4' },
]

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function fmt(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B'
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K'
  return String(Math.round(n))
}

function usd(n: number): string {
  return '$' + n.toFixed(n >= 100 ? 0 : 2)
}

function pct(part: number, whole: number): string {
  return whole > 0 ? Math.round((part / whole) * 100) + '%' : '0%'
}

function bar(value: number, max: number, width: number): string {
  const filled = max > 0 ? Math.round((value / max) * width) : 0
  return '█'.repeat(Math.max(value > 0 ? 1 : 0, filled))
}

function line(label: string, value: string, note = ''): string {
  return label.padEnd(24) + value.padStart(9) + (note ? '  ' + note : '')
}

function weekday(day: string): number {
  // Monday is 0
  return (new Date(day + 'T12:00:00').getDay() + 6) % 7
}

function heatmap(days: DayRow[]): string[] {
  const max = Math.max(1, ...days.map(d => d.replies))
  const first = days.length > 0 ? weekday(days[0].day) : 0
  const grid: string[][] = [[], [], [], [], [], [], []]
  const cells: (DayRow | null)[] = [...Array(first).fill(null), ...days]
  cells.forEach((cell, i) => {
    const row = i % 7
    let glyph = ' '
    if (cell !== null) {
      const r = cell.replies / max
      glyph = cell.replies === 0 ? '·' : r < 0.25 ? '░' : r < 0.5 ? '▒' : r < 0.75 ? '▓' : '█'
    }
    grid[row].push(glyph)
  })
  return grid.map((cols, i) => WEEKDAYS[i] + ' ' + cols.join(' '))
}

async function refresh($: EngineInterface): Promise<void> {
  await update($, status, () => 'loading')
  const script = `${$.plugin.root}/scripts/aggregate.py`
  try {
    let run
    try {
      run = await $.process.run(['/usr/bin/python3', script], { timeoutMs: 120000 })
    } catch {
      run = await $.process.run(['python3', script], { timeoutMs: 120000 })
    }
    if (run.exitCode !== 0) {
      await update($, status, () => 'ошибка: ' + run.stderr.slice(0, 200))
      return
    }
    const snap = JSON.parse(run.stdout) as Snapshot
    await update($, snapshot, () => snap)
    await $.store.set('snapshot', snap)
    await update($, status, () => 'idle')
  } catch (err) {
    await update($, status, () => 'ошибка: ' + String(err).slice(0, 200))
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'pulse',
      description: 'Статистика: реальные токены, стоимость и активность по всем сессиям',
    })
    const saved = (await $.store.get('snapshot')) as Snapshot | undefined
    if (saved !== undefined) {
      await update($, snapshot, () => saved)
    }

    return next(e)
  })

  on('command.run', { command: 'pulse' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Pulse', focus: true, closeOnEscape: true })
    const current = await read($, snapshot)
    const isStale = current === null || Date.now() - current.generatedAt > STALE_MS
    if (isStale) {
      await refresh($)
    }

    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const snap = await read($, snapshot)
    const current = await read($, tab)
    const state = await read($, status)

    const header = (
      <Box flexDirection="row" columnGap={2}>
        {TABS.map(t => (
          <Button
            key={'tab-' + t.id}
            label={t.label}
            hotkey={t.hotkey}
            plain
            dimColor={current !== t.id}
            onPress={() => update($, tab, () => t.id)}
          />
        ))}
        <Button key="refresh" label="Обновить" hotkey="r" plain onPress={() => refresh($)} />
      </Box>
    )

    if (snap === null) {
      return (
        <Box flexDirection="column">
          {header}
          <Text dimColor>{state === 'loading' || state === 'idle' ? 'Считаю по журналам сессий…' : state}</Text>
        </Box>
      )
    }

    const t = snap.totals
    const allTokens = t.input + t.output + t.cacheRead + t.cacheWrite
    const lines: string[] = []

    if (current === 'overview') {
      lines.push(
        `Сессий ${snap.sessions} · ответов ${snap.replies} · активных дней ${snap.activeDays} · серия ${snap.streak}`,
        '',
        line('Потрачено', usd(snap.costUSD), `сегодня ${usd(snap.todayCostUSD)}`),
        line('В активный день', usd(snap.activeDays > 0 ? snap.costUSD / snap.activeDays : 0)),
        line('Модель работала', snap.apiHours.toFixed(1) + ' ч'),
        '',
        line('Написано Claude', fmt(t.output), 'вывод'),
        line('Свежий ввод', fmt(t.input)),
        line('Запись в кэш', fmt(t.cacheWrite)),
        line('Чтение из кэша', fmt(t.cacheRead), pct(t.cacheRead, allTokens) + ' всех токенов'),
        line('Всего', fmt(allTokens)),
        '',
        `Пиковый час ${snap.peakHour === null ? '—' : snap.peakHour + ':00'}`,
        '',
        ...heatmap(snap.byDay),
      )
    } else if (current === 'days') {
      const last = snap.byDay.slice(-14).reverse()
      const maxReplies = Math.max(1, ...last.map(d => d.replies))
      lines.push('день        ответов  вывод   $ (по дню старта сессии)')
      for (const d of last) {
        const name = WEEKDAYS[weekday(d.day)]
        lines.push(
          `${d.day.slice(5)} ${name}  ${String(d.replies).padStart(6)}  ${fmt(d.output).padStart(6)}  ${usd(d.costUSD).padStart(7)}  ${bar(d.replies, maxReplies, 14)}`,
        )
      }
    } else if (current === 'models') {
      for (const m of snap.byModel) {
        lines.push(
          m.model,
          line('  стоимость', usd(m.costUSD), pct(m.costUSD, snap.costUSD) + ' всего'),
          line('  вывод', fmt(m.output)),
          line('  чтение из кэша', fmt(m.cacheRead)),
          '',
        )
      }
    } else {
      lines.push('Топ сессий по стоимости')
      for (const s of snap.topSessions) {
        lines.push(`${usd(s.costUSD).padStart(7)}  ${s.title.slice(0, 34)}`)
        lines.push(`         ${s.day.slice(5)} · ${s.project} · ${s.apiHours.toFixed(1)} ч`)
      }
      lines.push('', 'По проектам')
      for (const p of snap.byProject) {
        lines.push(`${usd(p.costUSD).padStart(7)}  ${p.name} (${p.sessions})`)
      }
    }

    return (
      <Box flexDirection="column">
        {header}
        <Text> </Text>
        {lines.map(text => (
          <Text>{text === '' ? ' ' : text}</Text>
        ))}
        <Text> </Text>
        <Text dimColor>
          {state === 'loading' ? 'обновляю…' : state === 'idle' ? '' : state} стоимость из журнала сессий, повторы
          ответов схлопнуты
        </Text>
      </Box>
    )
  })
}

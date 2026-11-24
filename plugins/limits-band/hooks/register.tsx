import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Breakdown, Limit, Tokens } from '../types'

const limits = atom({ plugin: 'limits-band', key: 'limits' } as const, [] as Limit[])
const tokens = atom({ plugin: 'limits-band', key: 'tokens' } as const, {
  input: 0,
  output: 0,
  cacheRead: 0,
} as Tokens)
const contextPercent = atom({ plugin: 'limits-band', key: 'contextPercent' } as const, null as number | null)
const costUsd = atom({ plugin: 'limits-band', key: 'costUsd' } as const, null as number | null)

const breakdown = atom({ plugin: 'limits-band', key: 'breakdown' } as const, null as Breakdown | null)

const LABELS: Record<string, string> = { five_hour: '5ч', seven_day: 'Неделя', spend_limit: 'Бюджет' }

const fmtTokens = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`

const fmtReset = (iso: string | undefined, now: number) => {
  if (!iso) return ''
  const ms = Date.parse(iso) - now
  if (!(ms > 0)) return ''
  const m = Math.round(ms / 60000)
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  if (d > 0) return ` (сброс ${d}д ${h}ч)`
  return h > 0 ? ` (сброс ${h}ч ${m % 60}м)` : ` (сброс ${m}м)`
}

const color = (p: number) => (p >= 90 ? 'red' : p >= 70 ? 'yellow' : 'green')

const PANE = 'limits-dashboard'
const TITLES: Record<string, string> = { five_hour: 'Лимит сессии (5 ч)', seven_day: 'Неделя, все модели', spend_limit: 'Бюджет' }

const bar = (p: number, width: number) => {
  const filled = Math.max(0, Math.min(width, Math.round((p / 100) * width)))
  return ['█'.repeat(filled), '░'.repeat(width - filled)]
}

const resetText = (iso: string | undefined, now: number) => fmtReset(iso, now).replace(/^ \((.*)\)$/, '$1')

const pad = (left: string, right: string, width: number) =>
  left + ' '.repeat(Math.max(1, width - left.length - right.length)) + right

type Measured = { rateLimits: Limit[]; context: { percent?: number }; cost?: { usd: number } }

async function store($: EngineInterface, u: Measured) {
  await update($, limits, () => u.rateLimits.map(l => ({ ...l })))
  await update($, contextPercent, () => u.context.percent ?? null)
  await update($, costUsd, () => u.cost?.usd ?? null)
}

const NAMES: Record<string, string> = {
  Messages: 'Сообщения',
  'MCP tools': 'MCP-инструменты',
  'System tools': 'Системные инструменты',
  Skills: 'Скиллы',
  'MCP server instructions': 'Инструкции MCP-серверов',
  'System prompt': 'Системный промпт',
  'Memory files': 'Файлы памяти',
  'Custom agents': 'Агенты',
  'Autocompact buffer': 'Буфер автосжатия',
  'Free space': 'Свободно',
  'MCP tools (deferred)': 'MCP-инструменты (отложены)',
  'System tools (deferred)': 'Системные (отложены)',
}
const PALETTE = ['#4C8BF5', '#E0623A', '#3FA27A', '#D49A2A', '#9A958E', '#8F8A84', '#85807A']

async function refreshBreakdown($: EngineInterface) {
  const u = await $.session.usage({ breakdown: 'summary' })
  const b = u.context.breakdown
  if (!b) return
  await update($, breakdown, () => ({
    categories: b.categories.map(c => ({ name: c.name, tokens: c.tokens, kind: c.kind })),
    total: b.totalTokens,
    max: b.rawMaxTokens,
    percent: b.percentage,
  }))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await $.command.register({ name: 'limits', description: 'Открыть дашборд лимитов и токенов' })
    void $.ui.open({ id: PANE, title: 'Лимиты' })
    await store($, await $.session.usage())
    await refreshBreakdown($)
    return r
  })

  on('session.measure', async ($, e, next) => {
    await store($, e)
    if (e.changed.includes('context')) await refreshBreakdown($)
    const five = e.rateLimits.find(l => l.kind === 'five_hour')
    if (e.changed.includes('rateLimits') && five && five.percentUsed >= 90) {
      $.ui.toast(`5-часовой лимит: ${five.percentUsed}%`)
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const u = e.usage
    if (u) {
      await update($, tokens, t => ({
        input: t.input + u.input_tokens + u.cache_creation_input_tokens,
        output: t.output + u.output_tokens,
        cacheRead: t.cacheRead + u.cache_read_input_tokens,
      }))
    }
    return next(e)
  })

  on('command.run', { command: 'limits' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Лимиты' })
    return { text: 'Дашборд лимитов открыт.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ls = await read($, limits)
    const t = await read($, tokens)
    const br = await read($, breakdown)
    const cost = await read($, costUsd)
    const now = await $.clock.now()
    const { Box, Text } = $.ui.resolve(e)
    const w = Math.max(24, Math.min(56, (e.viewport?.columns ?? 44) - 4))

    const line = (key: string, left: JSX.Element | string, right: string, rightBold = false) => (
      <Box key={key} flexDirection="row" justifyContent="space-between" width={w}>
        <Text>{left}</Text>
        <Text bold={rightBold} dimColor={!rightBold}>{right}</Text>
      </Box>
    )

    const used = br ? br.categories.filter(c => c.kind === 'used') : []
    const colorOf = (i: number) => PALETTE[Math.min(i, PALETTE.length - 1)]
    let rest = w
    const segs = used.map((c, i) => {
      const n = br && br.max > 0 ? Math.min(rest, Math.max(c.tokens > 0 ? 1 : 0, Math.round((c.tokens / br.max) * w))) : 0
      rest -= n
      return <Text key={`seg${i}`} color={colorOf(i)}>{'█'.repeat(n)}</Text>
    })

    const pct = (n: number) => (br && br.max > 0 ? `${((n / br.max) * 100).toFixed(1)}%` : '')

    return (
      <Box flexDirection="column">
        {br
          ? line('ctxh', <Text dimColor>Окно контекста</Text>, `${fmtTokens(br.total)} / ${fmtTokens(br.max)} (${br.percent}%)`)
          : <Text dimColor>Окно контекста: появится после первого ответа</Text>}
        {br ? (
          <Text>
            {segs}
            <Text dimColor>{'░'.repeat(Math.max(0, rest))}</Text>
          </Text>
        ) : null}
        {br
          ? br.categories.map((c, i) => {
              const sq = c.kind === 'used' ? colorOf(used.indexOf(c)) : undefined
              return line(
                `cat${i}`,
                <Text>
                  <Text color={sq} dimColor={!sq}>{'■ '}</Text>
                  <Text dimColor={c.kind === 'deferred'}>{NAMES[c.name] ?? c.name}</Text>
                </Text>,
                `${fmtTokens(c.tokens)}  ${c.kind === 'deferred' ? '—' : pct(c.tokens)}`,
              )
            })
          : null}
        <Text> </Text>
        <Text dimColor>Лимиты плана</Text>
        {ls.length === 0 ? <Text dimColor>Появятся после первого ответа модели.</Text> : null}
        {ls.map(l => {
          const [full, empty] = bar(l.percentUsed, w)
          const r = resetText(l.resetsAt, now)
          return (
            <Box key={l.kind} flexDirection="column" marginTop={1}>
              {line(`h${l.kind}`, TITLES[l.kind] ?? l.kind, `${r ? `сброс ${r}  ` : ''}${l.percentUsed}%`, true)}
              <Text>
                <Text color={color(l.percentUsed)}>{full}</Text>
                <Text dimColor>{empty}</Text>
              </Text>
            </Box>
          )
        })}
        <Text> </Text>
        <Text dimColor>Эта сессия</Text>
        {line('in', 'Вход', fmtTokens(t.input))}
        {line('out', 'Выход', fmtTokens(t.output))}
        {line('cache', 'Из кэша', fmtTokens(t.cacheRead))}
        {cost !== null ? line('cost', 'Стоимость по API-ценам', `$${cost.toFixed(2)}`) : null}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const ls = await read($, limits)
    const t = await read($, tokens)
    const ctx = await read($, contextPercent)
    const cost = await read($, costUsd)
    const now = await $.clock.now()
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box>
        {ls.length === 0 ? (
          <Text dimColor>Лимиты: появятся после первого ответа · </Text>
        ) : (
          ls.map(l => (
            <Text key={l.kind}>
              <Text dimColor>{LABELS[l.kind] ?? l.kind}: </Text>
              <Text color={color(l.percentUsed)}>{l.percentUsed}%</Text>
              <Text dimColor>{fmtReset(l.resetsAt, now)} · </Text>
            </Text>
          ))
        )}
        <Text dimColor>
          Сессия: {fmtTokens(t.input)} вх / {fmtTokens(t.output)} вых
          {t.cacheRead > 0 ? ` / ${fmtTokens(t.cacheRead)} кэш` : ''}
          {ctx !== null ? ` · контекст ${ctx}%` : ''}
          {cost !== null ? ` · $${cost.toFixed(2)}` : ''}
        </Text>
      </Box>
    )
  })
}

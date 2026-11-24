export type DayRow = {
  day: string
  replies: number
  output: number
  cacheRead: number
  costUSD: number
}

export type ModelRow = {
  model: string
  costUSD: number
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

export type ProjectRow = { name: string; costUSD: number; sessions: number }

export type SessionRow = {
  id: string
  title: string
  project: string
  day: string
  costUSD: number
  apiHours: number
  output: number
}

export type Snapshot = {
  generatedAt: number
  sessions: number
  replies: number
  activeDays: number
  streak: number
  peakHour: number | null
  totals: { input: number; output: number; cacheRead: number; cacheWrite: number }
  costUSD: number
  todayCostUSD: number
  apiHours: number
  openHours: number
  byModel: ModelRow[]
  byDay: DayRow[]
  byHour: number[]
  byProject: ProjectRow[]
  topSessions: SessionRow[]
}

export type Tab = 'overview' | 'days' | 'models' | 'sessions'

declare module 'claude-code' {
  interface PluginState {
    'stats-plus': { snapshot: Snapshot | null; tab: Tab; status: string }
  }
}

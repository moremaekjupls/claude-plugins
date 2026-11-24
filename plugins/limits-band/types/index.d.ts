export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
export type Category = { name: string; tokens: number; kind: string }
export type Breakdown = { categories: Category[]; total: number; max: number; percent: number }
export type Tokens = { input: number; output: number; cacheRead: number }

declare module 'claude-code' {
  interface PluginState {
    'limits-band': {
      limits: Limit[]
      tokens: Tokens
      contextPercent: number | null
      costUsd: number | null
      breakdown: Breakdown | null
    }
  }
}

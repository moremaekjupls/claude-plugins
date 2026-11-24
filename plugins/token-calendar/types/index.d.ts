export type Usage = { start: string; today: string; days: Record<string, number> }

declare module 'claude-code' {
  interface PluginState {
    'token-calendar': { usage: Usage | null }
  }
}

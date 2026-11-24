import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'

const { theme, problems } = makeColors({
  label: 'Terminal slate',
  only: 'dark',
  roles: { accent: '#d97757', danger: '#ee5a5a', success: '#4ec36b', warning: '#f4c02f', pro: '#a9a6f0' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#2a2c35',
        'surface-1': '#30323c',
        'surface-2': '#363843',
        'surface-3': '#2f313a',
        'text-primary': '#e8e8ea',
        'text-secondary': '#c4c5cc',
        'text-muted': '#9a9ca6',
      },
    },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  style: {
    Text: { fontFamily: ['mono'] },
    Heading: { color: '#d97757', fontFamily: ['mono'] },
    UserMessage: { backgroundColor: '#383a45', radius: 4, paddingX: 10 },
    ToolUse: { fontFamily: ['mono'] },
  },
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.toast(unpainted)
    const set = await $.theme.set(LOOK)
    if (!set.isDrawn) $.ui.status(set.reason)

    return next(e)
  })
}

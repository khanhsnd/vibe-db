import { useSettingsStore } from '@/stores/settings'

import { revealTheme } from './revealTheme'

export function useTheme() {
  const theme = useSettingsStore((s) => s.settings.theme)
  const update = useSettingsStore((s) => s.update)

  return {
    theme,
    toggleTheme: () => revealTheme(() => update({ theme: theme === 'dark' ? 'light' : 'dark' })),
  }
}

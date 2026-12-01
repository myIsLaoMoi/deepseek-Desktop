import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import type { Theme } from '../../app/theme.js'

const toHex = (rgb: string): string | null => {
  const match = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb)
  if (!match) {
    return null
  }
  const hex = match.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, '0'))
  return `#${hex.join('')}`
}

/** 状态栏跟随应用配色：底色取页面背景，图标反差色由深浅色决定 */
export const syncStatusBar = async (theme: Theme): Promise<void> => {
  if (!Capacitor.isNativePlatform()) {
    return
  }
  const background = toHex(getComputedStyle(document.body).backgroundColor)
  await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light })
  if (background) {
    await StatusBar.setBackgroundColor({ color: background })
  }
}

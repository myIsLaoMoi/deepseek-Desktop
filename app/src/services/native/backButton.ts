import { App } from '@capacitor/app'
import { isMobileLayout } from '../../app/viewport.js'
import { closeTopModal } from '../../components/base/Modal.js'
import { closeSearchPanel, useSearchPanel } from '../../components/search/searchPanelState.js'
import { closeMobileSider, useMobileSider } from '../../components/sider/mobileSiderState.js'
import { isNativeApp } from './files.js'

/**
 * 安卓返回键：先关闭最上层弹窗，再收起侧边栏抽屉和来源面板，都没有才退出应用。
 * 注册一次即可，处理函数直接读各模块的当前状态。
 */
export const setupBackButton = (): void => {
  if (!isNativeApp()) {
    return
  }
  void App.addListener('backButton', () => {
    if (closeTopModal()) {
      return
    }
    if (isMobileLayout() && useMobileSider.getState().open) {
      closeMobileSider()
      return
    }
    if (useSearchPanel.getState().entry !== null) {
      closeSearchPanel()
      return
    }
    void App.exitApp()
  })
}

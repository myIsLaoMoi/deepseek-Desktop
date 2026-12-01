import { useEffect, useState, type MouseEventHandler } from 'react'
import { translate } from '../../i18n/index.js'
import { getFileViewType, isImage } from '../../services/attachments.js'
import { loadFile } from '../../services/chat/db.js'
import { isNativeApp, shareFile } from '../../services/native/files.js'
import { showToast } from '../base/toastState.js'

const createViewUrl = (original: Blob, type: string) => {
  const blob = original.slice(0, original.size, type || 'application/octet-stream')
  if (type !== 'image/svg+xml') {
    return URL.createObjectURL(blob)
  }
  // SVG 缩略图用 data: 地址，单独打开图片时也与应用隔离。
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

type ViewState = { source: File | string; type: string; url: string | null; blob: Blob | null }

/** 草稿传 File，已发送的附件传 IndexedDB 原件 ID。 */
export const useFileView = (source: File | string, name: string) => {
  const type = getFileViewType(name)
  const [state, setState] = useState<ViewState>()
  useEffect(() => {
    let active = true
    const original = typeof source === 'string' ? loadFile(source) : Promise.resolve(source)
    const pending = original.then((blob) => {
      if (!active || !blob) {
        return null
      }
      return Promise.resolve(createViewUrl(blob, type)).then((url) => ({ url, blob }))
    }).catch(() => null)
    void pending.then((view) => {
      if (active) {
        setState({ source, type, url: view?.url ?? null, blob: view?.blob ?? null })
      }
    })
    return () => {
      active = false
      void pending.then((view) => {
        if (view?.url.startsWith('blob:')) {
          URL.revokeObjectURL(view.url)
        }
      })
    }
  }, [source, type])

  const url = state?.source === source && state.type === type ? state.url : undefined
  const blob = state?.source === source ? state.blob : null
  const image = isImage(type)
  const openInTab = type === 'application/pdf' || (image && type !== 'image/svg+xml')
  const action = openInTab ? { target: '_blank', rel: 'noreferrer' } : { download: name }
  // 原生 WebView 既不下载 blob: 也不新开标签页，改为写进缓存目录后交给系统分享面板
  const native = isNativeApp()
  const link = url
    ? native
      ? {
          href: url,
          onClick: (event: Parameters<MouseEventHandler<HTMLAnchorElement>>[0]) => {            event.preventDefault()
            if (!blob) {
              return
            }
            void shareFile(blob, name).catch((error: unknown) => {
              showToast(
                translate('fileOpenFailed', {
                  message: error instanceof Error ? error.message : String(error),
                })
              )
            })
          },
        }
      : { href: url, ...action }
    : undefined
  return { url, image, link }
}

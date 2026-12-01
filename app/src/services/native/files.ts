import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/** 原生容器内运行；浏览器里为 false */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform()

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      // readAsDataURL 的结果形如 data:<mime>;base64,<数据>，只取数据段
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

/**
 * 把应用生成的文件交给系统处理。
 * 原生 WebView 不处理 blob: 链接的下载，也无法新开标签页预览，
 * 因此先写进应用缓存目录，再交给系统分享面板，由用户选择保存或用其它应用打开。
 */
export const shareFile = async (blob: Blob, name: string): Promise<void> => {
  if (!isNativeApp()) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return
  }
  const path = `share/${name}`
  await Filesystem.writeFile({
    path,
    data: await toBase64(blob),
    directory: Directory.Cache,
    recursive: true,
  })
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache })
  await Share.share({ title: name, url: uri, dialogTitle: name })
}

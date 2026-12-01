---
name: deepseek-client-apk
description: 工作区 deepseek-Desktop：基于官方 chat-demo 改造的 DeepSeek 安卓客户端，Capacitor 打包，容器内构建 release APK 的完整流程与坑
---
# DeepSeek 安卓客户端（APK）

## 产品定位
用户嫌 DeepSeek 官方 App 开始限额（免费账号额度受限），要做「和 DeepSeek 一模一样、但设置里能自己填 API Key」的安卓 App。
**交付形态只有 Android APK**，明确不要 Web/PWA、不要 Windows exe。只接 DeepSeek 官方 API（不做第三方网关/多 Key）。

## 关键事实（已核实）
- 官方 2026-11-13 开放「全家桶应用 API」：联网搜索 `deepseek_web_search`、阅读链接 `deepseek_read_url`、文件输入、safety_check、会话 title、ASR/TTS（`/v1/tools/asr|tts`），并开源 MIT 客户端 [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo)。
- 换来的是按 token 计费（deepseek-flash 空闲 1 元/百万输入、4 元/百万输出），不是免费。
- chat-demo 走 **Anthropic Messages 协议**：`POST https://api.deepseek.com/anthropic/v1/messages`，header `x-api-key`，附件走 `/anthropic/v1/files`（带 `anthropic-beta: files-api-2025-04-14`），Key 校验 `GET /models`。**不是** OpenAI Chat Completions。
- 浏览器直连 CORS 已验证可通过（预检返回 `access-control-allow-origin` 回显 Origin）。

## 工程结构（~/workspace）
- `app/`：官方 chat-demo 源码（React 18 + TS + Rspack + zustand + idb），已接 Capacitor 6。
- `app/android/`：Capacitor 生成的 Android 工程，applicationId `io.github.mylao.deepseek`，minSdk 22 / targetSdk 34。
- `app/capacitor.config.json`：**必须用 JSON，不能用 .ts**（见坑 1）。
- `app/scripts/make-assets.mjs`：用 sharp 把 `assets/*.svg` 渲成 icon/splash PNG；再 `npx capacitor-assets generate --android`。
- `~/workspace/DeepSeek-1.2.apk`：已构建并验证的 release 包（versionCode 2 / versionName 1.2，package 名不变，同一 keystore 可覆盖升级）。

## 构建流程
```bash
cd ~/workspace/app
npm run build            # rspack 出 dist，约 2 秒
npx cap sync android
cd android
JAVA_HOME=/usr/lib/jvm/java-17-openjdk ANDROID_HOME=/root/android/sdk \
  /root/tools/gradle-8.11.1/bin/gradle assembleRelease --no-daemon --console=plain
# 产物 app/build/outputs/apk/release/app-release.apk
```
用 npm 而非 pnpm（容器无 pnpm/corepack；package.json 依赖均为精确版本，npm 可复现）。`android/local.properties` 需含 `sdk.dir=/root/android/sdk`。

## 已完成的定制
- 原生「保存/分享」：`src/services/native/files.ts` 的 `shareFile()`——原生下写 Cache 目录再走系统分享面板；浏览器下仍走 a[download]。导出历史、附件点击都已改接它。
- 返回键：`src/services/native/backButton.ts`，顺序为 弹窗 → 移动端抽屉 → 来源面板 → 退出。配套 `Modal.tsx` 导出 `closeTopModal()`、`viewport.ts` 导出 `isMobileLayout()`。
- 状态栏：`src/services/native/statusBar.ts`，由 `app/theme.ts` 的 `applyTheme` 调用，底色取 body 背景、图标反差色随深浅色。
- 设置页把 **API Key 挪到「通用设置」第一项**（原在「数据管理」），`ensureApiKey()` 改为打开 general 分组。
- 清单加了 `RECORD_AUDIO`、`MODIFY_AUDIO_SETTINGS`、`windowSoftInputMode=adjustResize`。Capacitor 6 自带 `onPermissionRequest` 处理麦克风与文件选择器，无需额外插件。
- 图标/启动页：蓝白手绘 SVG（浅蓝→天蓝渐变底 + 白色对话气泡 + 波浪线），未使用官方鲸鱼商标。

## 容器构建的坑（都会再遇到）
1. **Capacitor CLI 读不了 .ts 配置**：项目装的 TypeScript 7 移除了 `ModuleKind.CommonJS`，`@capacitor/cli` 解析 ts 配置直接崩。改用 `capacitor.config.json`。
2. **Groovy DSL 缓存损坏**：报 `Could not read workspace metadata from .../caches/8.11.1/groovy-dsl/<hash>/metadata.bin`。那些目录是 0 字节残骸，`mv` 整个 `groovy-dsl` 目录让 Gradle 重建即可。
3. **`mergeDebugJavaResource` 失败 `Failed to delete '/tmp/tempdir_*'`**：Capacitor 6 带 AGP **8.2.1**，其 apkzlib **未打补丁**（只有 8.7.2/8.9.2 打过）。补丁源码在 `/tmp/apkzlib-patch-821/`，已编译并 `jar uf` 写进 8.2.1 的 jar（备份为 `.jar.bak`）。补丁语义：`Files.deleteIfExists` + 最多 10 次、20ms 退避、文件不存在即视为成功。
4. Gradle 必须 JDK 17、禁用 ./gradlew，见全局记忆 android-build-env。

## 模型与思考强度（2026-12 新增）
- 官方模型只有 `deepseek-flash` 与 `deepseek-v4-pro`；**Pro 不支持图片输入**，Flash 支持。
- 思考强度走 Anthropic 兼容字段 `output_config: { effort: 'low' | 'high' | 'max' }`，默认 high；`thinking.budget_tokens` 会被服务端忽略。
- 设置存 localStorage：`chat-demo:model`、`chat-demo:thinking-effort`；每条 `AssistantMessage` 记录 `model`/`effort`，续写沿用原回答的配置。
- 输入框功能行：模型菜单（Flash/Pro）、深度思考菜单（关闭/低/高/极高，选中档位同时开启思考）、智能搜索；设置页「通用设置」也有模型与强度。
- Pro 下添加图片会 toast 拦截；发送前还会检查当前分支历史里的图片，避免服务端 400。

## 性能约定
- `MessageList` 分页渲染：首屏最近 `PAGE_SIZE=40` 条，向上滚到距顶部 160px 内自动补载并保持滚动位置；切换会话用 `key={session.id}` 重置分页。
- 移动端 Modal 去掉了 `backdrop-filter` 全屏模糊；弹窗与抽屉使用 0.16–0.18s 的 transform/opacity 入场动画。

## 用量与费用（2026-12 新增）
- `src/services/chat/usage.ts`：按最近一次请求的 usage 统计缓存命中/未命中/输出 token，按官方人民币价目表估算费用。
- 人民币价（元/百万 token）：Flash 闲时 0.02 / 1 / 4，高峰 0.04 / 2 / 8；Pro 闲时 0.15 / 4.5 / 13.5，高峰 0.3 / 9 / 27。
- 高峰为北京时间工作日 09:00–12:00、14:00–18:00；法定节假日未单独排除。每条 `AssistantMessage` 新增可选 `usageAt`（最近一次请求开始时间）用于按时段计价，旧记录回退 `createdAt`。
- `UsageSummary` 组件显示「36,360 tokens · 约 ¥0.0056」样式的用量条，点击弹窗展示本条明细与会话累计（会跨分支累加，含所有实际发出的请求）。
- 重新生成改为先弹确认框，确认后才调用 `regenerateReply`；原回答作为版本保留。

## 已知限制
- 用户未在真机复验前，WebView 内 blob: 预览 PDF/图片已改为分享面板；若某个路径仍走 `<a download>` 会无效。
- 签名用的是自签名 keystore（`app/android/app/release.keystore`，已 gitignore），口令 `deepseek123`；换机重装需同一个 keystore 才能覆盖升级。
- 搜索/文件/语音等全家桶能力只在 `deepseek-flash` 上可用。
- 续写（continueReply）后 `usage` 只保留最后一次请求，会话累计会把一条续写回答按最后一次请求计费，偏低估。
- Pro 不支持图片；带图片的历史会话切换到 Pro 后发送会被客户端拦截并提示切回 Flash。
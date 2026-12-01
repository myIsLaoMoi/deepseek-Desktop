import type { ChatModel, MessageUsage } from '../api/types.js'
import type { Message } from './types.js'

/** 人民币价目表，单位：元/百万 token */
type Price = {
  /** 输入，缓存命中 */
  cacheHit: number
  /** 输入，未命中缓存（含写入缓存的部分） */
  cacheMiss: number
  output: number
}

type ModelPrices = { peak: Price; offPeak: Price }

const PRICES: Record<ChatModel, ModelPrices> = {
  'deepseek-flash': {
    offPeak: { cacheHit: 0.02, cacheMiss: 1, output: 4 },
    peak: { cacheHit: 0.04, cacheMiss: 2, output: 8 },
  },
  'deepseek-v4-pro': {
    offPeak: { cacheHit: 0.15, cacheMiss: 4.5, output: 13.5 },
    peak: { cacheHit: 0.3, cacheMiss: 9, output: 27 },
  },
}

const SHANGHAI_TIME = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Shanghai',
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
})

/** 高峰为北京时间工作日 09:00–12:00、14:00–18:00，其余闲时；法定节假日未单独排除。 */
export const isPeakTime = (at: number): boolean => {
  const parts = SHANGHAI_TIME.formatToParts(new Date(at))
  const weekday = parts.find((part) => part.type === 'weekday')?.value
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? NaN)
  if (!weekday || weekday === 'Sat' || weekday === 'Sun' || Number.isNaN(hour)) {
    return false
  }
  return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18)
}

export const getPrices = (model: ChatModel | null, at: number): { peak: boolean; price: Price } => {
  const prices = PRICES[model ?? 'deepseek-flash']
  const peak = isPeakTime(at)
  return { peak, price: peak ? prices.peak : prices.offPeak }
}

export type UsageEstimate = {
  cacheHitTokens: number
  cacheMissTokens: number
  outputTokens: number
  totalTokens: number
  peak: boolean
  cost: number
}

/** 按最近一次请求的用量估算费用；没有可计费用量时返回 null。 */
export const estimateUsage = (
  usage: MessageUsage | undefined,
  model: ChatModel | null,
  at: number
): UsageEstimate | null => {
  if (!usage) {
    return null
  }
  const cacheHitTokens = usage.cache_read_input_tokens ?? 0
  const cacheMissTokens = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0)
  const outputTokens = usage.output_tokens ?? 0
  const totalTokens = cacheHitTokens + cacheMissTokens + outputTokens
  if (totalTokens === 0) {
    return null
  }
  const { peak, price } = getPrices(model, at)
  const cost =
    (cacheHitTokens * price.cacheHit +
      cacheMissTokens * price.cacheMiss +
      outputTokens * price.output) /
    1_000_000
  return { cacheHitTokens, cacheMissTokens, outputTokens, totalTokens, peak, cost }
}

export type UsageTotal = {
  replies: number
  cacheHitTokens: number
  cacheMissTokens: number
  outputTokens: number
  totalTokens: number
  cost: number
}

/** 累加会话内所有分支的回答：每条都单独按时段计价。 */
export const sumSessionUsage = (messages: Message[]): UsageTotal => {
  const total: UsageTotal = {
    replies: 0,
    cacheHitTokens: 0,
    cacheMissTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    cost: 0,
  }
  for (const message of messages) {
    if (message.role !== 'assistant') {
      continue
    }
    const estimate = estimateUsage(
      message.usage,
      message.model,
      message.usageAt ?? message.createdAt
    )
    if (!estimate) {
      continue
    }
    total.replies += 1
    total.cacheHitTokens += estimate.cacheHitTokens
    total.cacheMissTokens += estimate.cacheMissTokens
    total.outputTokens += estimate.outputTokens
    total.totalTokens += estimate.totalTokens
    total.cost += estimate.cost
  }
  return total
}

export const formatTokens = (tokens: number) => tokens.toLocaleString('en-US')

export const formatCost = (cost: number) => {
  if (cost <= 0) {
    return '¥0'
  }
  if (cost < 0.0001) {
    return '<¥0.0001'
  }
  return `¥${cost.toFixed(4).replace(/\.?0+$/, '')}`
}

export const formatPrice = (price: number) => `¥${price}`

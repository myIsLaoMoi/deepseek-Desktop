import { useState } from 'react'
import { useTranslate } from '../../i18n/index.js'
import { useChatStore } from '../../services/chat/store.js'
import type { AssistantMessage } from '../../services/chat/types.js'
import {
  estimateUsage,
  formatCost,
  formatPrice,
  formatTokens,
  getPrices,
  sumSessionUsage,
  type UsageTotal,
} from '../../services/chat/usage.js'
import { Button } from '../base/Button.js'
import { Modal } from '../base/Modal.js'
import styles from './UsageSummary.module.css'

/** 每条回答的 token 用量与估算费用；点击打开明细。 */
export const UsageSummary = ({
  sessionId,
  message,
}: {
  sessionId: string
  message: AssistantMessage
}) => {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [sessionTotal, setSessionTotal] = useState<UsageTotal | null>(null)
  const at = message.usageAt ?? message.createdAt
  const usage = estimateUsage(message.usage, message.model, at)
  if (!usage) {
    return null
  }
  const { price } = getPrices(message.model, at)
  const openDetail = () => {
    const session = useChatStore.getState().sessionCache[sessionId]
    setSessionTotal(sumSessionUsage(session?.messages ?? [message]))
    setOpen(true)
  }
  const model = t(message.model === 'deepseek-v4-pro' ? 'settingsModelPro' : 'settingsModelFlash')
  return (
    <>
      <button
        type="button"
        className={styles.usage}
        aria-label={t('usageTitle')}
        onClick={openDetail}
      >
        <span>
          {t('usageSummary', {
            tokens: formatTokens(usage.totalTokens),
            cost: formatCost(usage.cost),
          })}
        </span>
      </button>
      {open ? (
        <Modal
          title={t('usageTitle')}
          closable
          className={styles.dialog}
          mainClassName={styles.dialogMain}
          onClose={() => setOpen(false)}
          footer={
            <Button variant="outlined" onClick={() => setOpen(false)}>
              {t('close')}
            </Button>
          }
        >
          <div className={styles.sectionTitle}>{t('usageThisReply')}</div>
          <Row label={t('usageModel')} value={model} />
          <Row label={t('usagePeriod')} value={usage.peak ? t('usagePeak') : t('usageOffPeak')} />
          <PriceRow
            label={t('usageInputCacheHit')}
            unitPrice={t('usageUnitPrice', { price: formatPrice(price.cacheHit) })}
            tokens={usage.cacheHitTokens}
            cost={(usage.cacheHitTokens * price.cacheHit) / 1_000_000}
          />
          <PriceRow
            label={t('usageInputCacheMiss')}
            unitPrice={t('usageUnitPrice', { price: formatPrice(price.cacheMiss) })}
            tokens={usage.cacheMissTokens}
            cost={(usage.cacheMissTokens * price.cacheMiss) / 1_000_000}
          />
          <PriceRow
            label={t('usageOutput')}
            unitPrice={t('usageUnitPrice', { price: formatPrice(price.output) })}
            tokens={usage.outputTokens}
            cost={(usage.outputTokens * price.output) / 1_000_000}
          />
          <Row
            total
            label={t('usageTotal')}
            value={`${formatTokens(usage.totalTokens)} · ${formatCost(usage.cost)}`}
          />
          {sessionTotal && sessionTotal.replies > 0 ? (
            <div className={styles.sectionDivider}>
              <div className={styles.sectionTitle}>{t('usageSessionTotal')}</div>
              <Row
                label={t('usageInputCacheHit')}
                value={formatTokens(sessionTotal.cacheHitTokens)}
              />
              <Row
                label={t('usageInputCacheMiss')}
                value={formatTokens(sessionTotal.cacheMissTokens)}
              />
              <Row label={t('usageOutput')} value={formatTokens(sessionTotal.outputTokens)} />
              <Row
                total
                label={t('usageTotal')}
                value={`${formatTokens(sessionTotal.totalTokens)} · ${formatCost(sessionTotal.cost)}`}
              />
              <div className={styles.hint}>
                {t('usageReplies', { count: sessionTotal.replies })}
              </div>
            </div>
          ) : null}
          <div className={styles.hint}>{t('usageEstimateHint')}</div>
        </Modal>
      ) : null}
    </>
  )
}

const Row = ({
  label,
  value,
  total = false,
}: {
  label: string
  value: string
  total?: boolean
}) => (
  <div className={total ? `${styles.row} ${styles.total}` : styles.row}>
    <span className={styles.label}>{label}</span>
    <span className={styles.value}>{value}</span>
  </div>
)

const PriceRow = ({
  label,
  unitPrice,
  tokens,
  cost,
}: {
  label: string
  unitPrice: string
  tokens: number
  cost: number
}) => (
  <div className={styles.row}>
    <span>
      <span className={styles.label}>{label}</span>
      <span className={styles.unit}>{unitPrice}</span>
    </span>
    <span className={styles.value}>
      <span>{formatTokens(tokens)}</span>
      <span className={styles.cost}>{formatCost(cost)}</span>
    </span>
  </div>
)

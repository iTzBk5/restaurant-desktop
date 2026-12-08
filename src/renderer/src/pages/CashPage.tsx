import { useEffect, useState } from 'react'
import type { ApiResult, CashSessionRecord } from '../../../shared/api'
import { formatMoney, parseMoneyInput } from '../utils/money'

function value<T>(result: ApiResult<T>): T {
  if (!result.success) throw new Error(result.error.message)
  return result.data
}

export function CashPage(): React.JSX.Element {
  const [session, setSession] = useState<CashSessionRecord | null>(null)
  const [amount, setAmount] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function load(): Promise<void> {
    try {
      setSession(value(await window.restaurant.cash.current()))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load cash session.')
    }
  }
  useEffect(() => {
    const handle = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(handle)
  }, [])
  async function submit(action: () => Promise<ApiResult<CashSessionRecord>>): Promise<void> {
    const amountMinor = parseMoneyInput(amount)
    if (amountMinor === null) {
      setError('Enter a valid amount in DZD.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const next = value(await action())
      setSession(next)
      setAmount('0')
      setNotice('Cash session updated.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update cash session.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="phase-page">
      <div className="phase-heading">
        <div>
          <div className="eyebrow dashboard-eyebrow">
            REGISTER <span className="eyebrow-dot" /> PHASE 03
          </div>
          <h1>Cash session</h1>
          <p>
            A cash session is one cashier shift: it tracks starting cash, cash sales and refunds,
            and the final drawer count so you can see any difference.
          </p>
        </div>
        <span className={`phase-status ${session?.status === 'OPEN' ? 'warning' : 'neutral'}`}>
          <i />
          {session?.status === 'OPEN' ? 'Session open' : 'Session closed'}
        </span>
      </div>
      {error && (
        <div className="phase-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="pos-notice" role="status">
          {notice}
        </div>
      )}
      <section className="phase-panel cash-session-panel" style={{ maxWidth: 760 }}>
        {session?.status === 'OPEN' ? (
          <>
            <div className="phase-panel-head">
              <div>
                <h2>Open drawer</h2>
                <p>
                  Opened by {session.openedByName} · {new Date(session.openedAt).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="detail-totals">
              <div>
                <span>Opening cash</span>
                <b>{formatMoney(session.openingCashMinor)}</b>
              </div>
              <div className="detail-grand-total">
                <span>Expected cash now</span>
                <strong>{formatMoney(session.expectedCashMinor)}</strong>
              </div>
            </div>
            <label className="phase-field">
              Counted closing cash (DZD)
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <div className="phase-actions">
              <button
                className="primary-button"
                disabled={busy}
                onClick={() =>
                  void submit(() =>
                    window.restaurant.cash.close({
                      closingCashMinor: parseMoneyInput(amount) ?? -1
                    })
                  )
                }
              >
                Close session with this count
              </button>
              <button
                className="quiet-button"
                disabled={busy}
                onClick={() => {
                  const kind = window.confirm('Add cash? Choose Cancel to record a withdrawal.')
                    ? 'ADDITION'
                    : 'WITHDRAWAL'
                  const reason = window.prompt(`Reason for ${kind.toLowerCase()}`)
                  if (reason)
                    void submit(() =>
                      window.restaurant.cash.movement({
                        type: kind,
                        amountMinor: parseMoneyInput(amount) ?? -1,
                        reason
                      })
                    )
                }}
              >
                Record addition / withdrawal
              </button>
            </div>
            <small>Closing preserves the expected amount and the difference from your count.</small>
          </>
        ) : session?.status === 'CLOSED' ? (
          <>
            <div className="phase-panel-head">
              <div>
                <h2>Session closed</h2>
                <p>
                  Opened by {session.openedByName} · {new Date(session.openedAt).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="detail-totals">
              <div>
                <span>Expected cash</span>
                <b>{formatMoney(session.expectedCashMinor)}</b>
              </div>
              <div>
                <span>Counted cash</span>
                <b>{formatMoney(session.closingCashMinor ?? 0)}</b>
              </div>
              <div className="detail-grand-total">
                <span>Difference</span>
                <strong>{formatMoney(session.differenceMinor ?? 0)}</strong>
              </div>
            </div>
            <button
              className="primary-button"
              onClick={() => {
                setSession(null)
                setAmount('0')
              }}
            >
              Open next cash session
            </button>
          </>
        ) : (
          <>
            <div className="phase-panel-head">
              <div>
                <h2>Open a cash session</h2>
                <p>Cash payments and cash refunds require an open session.</p>
              </div>
            </div>
            <label className="phase-field">
              Opening cash balance (DZD)
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <button
              className="primary-button"
              disabled={busy}
              onClick={() =>
                void submit(() =>
                  window.restaurant.cash.open({ openingCashMinor: parseMoneyInput(amount) ?? -1 })
                )
              }
            >
              Open cash session
            </button>
          </>
        )}
      </section>
    </div>
  )
}

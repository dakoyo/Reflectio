import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { repairPrompt, type Diagnostic } from '../rpf/diagnostic'

export function RepairAction({ problem }: { problem: Diagnostic }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const copied = status === 'copied'
  async function copy() {
    try {
      await navigator.clipboard.writeText(repairPrompt(problem))
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }
  return (
    <>
      <button
        type="button"
        className="primary"
        onClick={copy}
        aria-live="polite"
      >
        {copied ? (
          <Check size={17} aria-hidden="true" />
        ) : (
          <Copy size={17} aria-hidden="true" />
        )}
        {copied ? 'コピーしました' : '修正プロンプトをコピー'}
      </button>
      {status === 'manual' && (
        <textarea
          readOnly
          aria-label="修正プロンプト"
          rows={6}
          value={repairPrompt(problem)}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
        />
      )}
    </>
  )
}

'use client'

import { useState } from 'react'
import { getPhoneDiagnosticProblems, type PhoneEncryptionDiagnostics } from '@/lib/educator-roster'

/** Vérification à la demande du chiffrement des téléphones dans le classeur. */
export function usePhoneEncryptionDiagnostics() {
  const [pending, setPending] = useState(false)
  const [requestError, setRequestError] = useState('')
  const [diagnostics, setDiagnostics] = useState<PhoneEncryptionDiagnostics | null>(null)

  const run = async () => {
    setPending(true)
    setRequestError('')
    setDiagnostics(null)
    try {
      const response = await fetch('/api/educators/contacts/diagnostics', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Diagnostic impossible.')
      setDiagnostics(result as PhoneEncryptionDiagnostics)
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : 'Diagnostic impossible.')
    } finally {
      setPending(false)
    }
  }

  return {
    pending,
    checked: diagnostics !== null,
    error: requestError || getPhoneDiagnosticProblems(diagnostics).join(' '),
    run,
  }
}

export type PhoneEncryptionDiagnosticsState = ReturnType<typeof usePhoneEncryptionDiagnostics>

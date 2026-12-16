import { useState } from 'react'
import type { FormEvent } from 'react'

export function useAuthSubmit({
  action,
  mapError,
  onSuccess,
}: {
  action: () => Promise<{ error: unknown }>
  mapError: (error: unknown) => string
  onSuccess: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    try {
      const result = await action()
      if (result.error) {
        setError(mapError(result.error))
        setPending(false)
        return
      }
      onSuccess()
    } catch {
      setError(mapError(null))
      setPending(false)
    }
  }

  return { pending, error, handleSubmit }
}

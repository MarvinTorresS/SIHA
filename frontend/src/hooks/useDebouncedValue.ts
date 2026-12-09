import { useEffect, useState } from "react"

/**
 * Devuelve `value` recién cuando dejó de cambiar durante `delayMs`.
 * Sirve para no reaccionar a cada tecla (ej. consultar una API recién
 * cuando la persona terminó de escribir).
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    // Si el valor cambia antes de tiempo, se cancela la espera anterior.
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

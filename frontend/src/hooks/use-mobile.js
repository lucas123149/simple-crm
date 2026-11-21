import * as React from "react"

// Celular em pé (< 768px) ou celular/tablet pequeno deitado (ponteiro de toque e pouca altura):
// nos dois casos o menu vira gaveta, em vez de ocupar um terço da tela.
const QUERY = "(max-width: 767px), (pointer: coarse) and (max-height: 500px)"

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(() => (typeof window === "undefined" ? false : window.matchMedia(QUERY).matches))

  React.useEffect(() => {
    const mql = window.matchMedia(QUERY)
    const onChange = () => setIsMobile(mql.matches)
    mql.addEventListener("change", onChange)
    onChange()
    return () => mql.removeEventListener("change", onChange)
  }, [])

  return isMobile
}

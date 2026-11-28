import { useEffect, useState } from 'react'
import { BrowserRouter } from 'react-router-dom'
import type { Servicios } from './app/fundacion'
import { conectarSupabase } from './data/supabase'
import { PantallaConfigurarSupabase } from './ui/PantallaConfigurarSupabase'
import { RutasFundacion } from './ui/RutasFundacion'

const DEMO = import.meta.env.DEV && import.meta.env.VITE_DEMO === '1'

const serviciosSupabase = DEMO
  ? null
  : conectarSupabase(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_ANON_KEY,
    )

export default function App() {
  const [servicios, setServicios] = useState<Servicios | null>(serviciosSupabase)
  const [cargandoDemo, setCargandoDemo] = useState(DEMO)

  useEffect(() => {
    if (!DEMO) return
    let vigente = true
    void import('./app/serviciosDemo').then(({ serviciosDemo }) => {
      if (!vigente) return
      setServicios(serviciosDemo())
      setCargandoDemo(false)
    })
    return () => {
      vigente = false
    }
  }, [])

  return (
    <BrowserRouter>
      <a href="#contenido" className="hogar-skip-link">
        Saltar al contenido principal
      </a>
      {cargandoDemo ? (
        <div
          role="status"
          aria-live="polite"
          className="p-6 text-sm text-hogar-tinta-suave"
        >
          Preparando datos de demostración…
        </div>
      ) : servicios ? (
        <RutasFundacion servicios={servicios} />
      ) : (
        <PantallaConfigurarSupabase />
      )}
    </BrowserRouter>
  )
}

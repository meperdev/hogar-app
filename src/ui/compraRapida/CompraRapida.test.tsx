// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CatalogoCompra, ControladorCompraRapida } from '../../app/compraRapida'
import { crearControladorCompraRapida } from '../../app/controladorCompraRapida'
import type { Hogar, Servicios, Sesion } from '../../app/fundacion'
import { PuertoEnMemoria } from '../../app/puertoEnMemoria'
import { centavosUsd } from '../../domain/dolares'
import { RutasFundacion } from '../RutasFundacion'
import { ProveedorCompraRapida, useCompraRapida } from './ContextoCompraRapida'
import { PantallaCompraCuotas } from './PantallaCompraCuotas'
import { notificarCatalogoActualizado } from '../eventosDatos'

const mockJsQr = vi.hoisted(() => vi.fn())
vi.mock('jsqr', () => ({ default: mockJsQr }))

const raices: Root[] = []
const CUFE_VALIDO = 'a8f39d2c'.repeat(12)
const CUFE_URL = 'c4b18e09'.repeat(12)

const CATALOGO_PRUEBA: CatalogoCompra = {
  categorias: [
    { id: '018f4a1e-0000-7000-8000-000000000101', nombre: 'Mercado', icono: null, orden: 1 },
    { id: '018f4a1e-0000-7000-8000-000000000102', nombre: 'Mascotas', icono: null, orden: 2 },
    { id: '018f4a1e-0000-7000-8000-000000000103', nombre: 'Transporte', icono: null, orden: 3 },
    { id: '018f4a1e-0000-7000-8000-000000000104', nombre: 'Arriendo', icono: null, orden: 4 },
    { id: '018f4a1e-0000-7000-8000-000000000105', nombre: 'Servicios', icono: null, orden: 5 },
    { id: '018f4a1e-0000-7000-8000-000000000106', nombre: 'Hogar', icono: null, orden: 6 },
  ],
  medios: [
    { tipo: 'tarjeta', id: '018f4a1e-0000-7000-8000-000000000201', nombre: 'Visa ••4521 (Santiago)', ambito: 'hogar', ultimos4: '4521', diaCorte: 15, diaPago: 25, tasa: { tipo: 'EA', ppm: 283200 } },
    { tipo: 'medio', id: '018f4a1e-0000-7000-8000-000000000202', nombre: 'Efectivo', ambito: null },
    { tipo: 'prestamo', id: '018f4a1e-0000-7000-8000-000000000203', nombre: 'Remodelación cocina (Hogar)', ambito: 'hogar', disponible: 2_500_000, fechaGiro: '2026-10-01' },
  ],
}

function hogarDePrueba(): Hogar {
  const santiago = { id: '018f4a1e-0000-7000-8000-0000000000a1', nombre: 'Santiago', rol: 'admin' as const, activo: true }
  return { id: '018f4a1e-0000-7000-8000-000000000001', nombre: 'Casa Santiago y Ana', miembroActual: santiago, miembros: [santiago] }
}

function crearControladorReal(hogar: Hogar, recordarMedio = true) {
  const port = new PuertoEnMemoria(CATALOGO_PRUEBA)
  if (recordarMedio) port.preferencias.set(`ultimo_medio_de_pago_id:${hogar.miembroActual.id}`, CATALOGO_PRUEBA.medios[0]!.id)
  port.alias.set('890900608', { nombreComercio: 'Almacenes Éxito', categoriaId: CATALOGO_PRUEBA.categorias[0]!.id })
  let seq = 0
  const controlador = crearControladorCompraRapida({
    port,
    alcance: { hogarId: hogar.id, miembroId: hogar.miembroActual.id },
    ahora: () => new Date('2026-11-22T15:00:00Z'),
    nuevoId: () => `018f4a1e-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
    programar: () => {},
  })
  return { controlador, port }
}

async function montarApp(opts?: { rutaInicial?: string; controlador?: ControladorCompraRapida; hogar?: Hogar }) {
  const hogar = opts?.hogar ?? hogarDePrueba()
  let notificar: (sesion: Sesion | null) => void = () => {}
  const servicios: Servicios = {
    auth: { observarSesion: (cb) => { notificar = cb; return () => {} }, pedirCodigo: vi.fn(async () => {}), verificarCodigo: vi.fn(async () => {}), salir: vi.fn(async () => notificar(null)) },
    hogares: { cargar: vi.fn(async () => hogar), crear: vi.fn(async () => ({ hogarId: hogar.id, miembroId: hogar.miembroActual.id })) },
    ...(opts?.controlador ? { compras: () => opts.controlador! } : {}),
  }
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  raices.push(raiz)
  await act(async () => { raiz.render(<MemoryRouter initialEntries={[opts?.rutaInicial ?? '/']}><RutasFundacion servicios={servicios} /></MemoryRouter>) })
  await act(async () => notificar({ usuarioId: hogar.miembroActual.id }))
  await act(async () => { await Promise.resolve() })
  return { contenedor }
}

function escribir(input: HTMLInputElement | HTMLTextAreaElement, valor: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(input, valor)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

const boton = (c: HTMLElement, texto: string) =>
  [...c.querySelectorAll('button')].find(
    (b) => b.getAttribute('aria-label') === texto || b.textContent?.trim() === texto,
  )
const tecla = (c: HTMLElement, texto: string) => [...(c.querySelector('[aria-label="Teclado numérico COP"]')?.querySelectorAll('button') ?? [])].find((b) => b.textContent?.trim() === texto)
const chipCuotas = (c: HTMLElement, texto: string) =>
  [...(c.querySelector('[aria-label^="Número de cuotas"]')?.querySelectorAll('button') ?? [])].find(
    (b) => b.textContent?.trim().endsWith(texto),
  )

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(async () => {
  await act(async () => { for (const r of raices.splice(0)) r.unmount() })
  document.body.innerHTML = ''
})

const TARJETA_LIBRE_ID = '018f4a1e-0000-7000-8000-000000000204'
const CATALOGO_LIBRE: CatalogoCompra = {
  ...CATALOGO_PRUEBA,
  medios: [
    ...CATALOGO_PRUEBA.medios,
    {
      tipo: 'tarjeta',
      id: TARJETA_LIBRE_ID,
      nombre: 'Alkosto Hogar',
      ambito: 'hogar',
      ultimos4: '9012',
      diaCorte: 5,
      diaPago: 26,
      tasa: null,
      pagoLibre: true,
    },
  ],
}

function crearControladorLibre(medioRecordado?: string) {
  const hogar = hogarDePrueba()
  const port = new PuertoEnMemoria(CATALOGO_LIBRE)
  if (medioRecordado) {
    port.preferencias.set(`ultimo_medio_de_pago_id:${hogar.miembroActual.id}`, medioRecordado)
  }
  let seq = 0
  const controlador = crearControladorCompraRapida({
    port,
    alcance: { hogarId: hogar.id, miembroId: hogar.miembroActual.id },
    ahora: () => new Date('2026-11-22T15:00:00Z'),
    nuevoId: () => `018f4a1e-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
    programar: () => {},
  })
  return { controlador, port }
}

describe('Compra rápida UI (controlador real)', () => {
  it('muestra la pantalla vacía cuando servicios.compras es undefined', async () => {
    const { contenedor } = await montarApp()
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
    expect(contenedor.textContent).toContain('Aún no hay compras')
    expect(contenedor.querySelector('#monto-input')).toBeNull()
  })

  it('registra mercado $85.000 en 3 acciones y deshace en PuertoEnMemoria', async () => {
    const { controlador, port } = crearControladorReal(hogarDePrueba())
    const { contenedor } = await montarApp({ controlador })

    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
    expect(boton(contenedor, 'Hogar')?.getAttribute('aria-pressed')).toBe('true')

    await act(async () => tecla(contenedor, '8')?.click())
    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    expect(contenedor.querySelector<HTMLInputElement>('#monto-input')?.value).toBe('85.000')

    await act(async () => boton(contenedor, 'Mercado')?.click())
    const cta = contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')
    expect(cta?.textContent).toBe('Guardar $85.000')
    expect(cta?.className).toContain('min-h-11')

    await act(async () => cta?.click())
    expect(port.pendientes.size).toBe(1)
    expect(contenedor.querySelector('[role="status"]')?.textContent).toContain('Guardado: Mercado $85.000')

    await act(async () => boton(contenedor, 'Deshacer')?.click())
    expect(port.pendientes.size).toBe(0)
    expect(contenedor.textContent).toContain('Compra deshecha.')
  })

  it('valida $0, falta de categoría y foco en nota si falla descripción', async () => {
    const { controlador } = crearControladorReal(hogarDePrueba())
    const { contenedor } = await montarApp({ controlador })
    const cta = contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')
    expect(cta?.getAttribute('aria-disabled')).toBe('true')

    await act(async () => cta?.click())
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain('Ingresa un monto mayor a $0')
    expect(document.activeElement?.id).toBe('monto-input')

    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => cta?.click())
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain('Elige una categoría para guardar')
    expect(document.activeElement?.textContent).toContain('Mercado')

    const segundo = await montarApp({ controlador: { ...controlador, validar: () => ({ campo: 'descripcion', mensaje: 'Descripción inválida' }) } })
    await act(async () => segundo.contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(document.activeElement?.id).toBe('nota-compra')
  })

  it('cambia a Personal, oculta cuotas al pasar de tarjeta a préstamo y pide confirmación < 60 s real', async () => {
    const { controlador, port } = crearControladorReal(hogarDePrueba())
    const { contenedor } = await montarApp({ controlador })

    await act(async () => boton(contenedor, 'Personal')?.click())
    expect(boton(contenedor, 'Personal')?.getAttribute('aria-pressed')).toBe('true')
    expect(contenedor.textContent).not.toContain('Solo visible para Santiago')

    await act(async () => boton(contenedor, 'Hogar')?.click())
    await act(async () => boton(contenedor, 'Visa ••4521 (Santiago)')?.click())
    expect(contenedor.querySelector('[aria-label^="Número de cuotas"]')).not.toBeNull()

    const select = contenedor.querySelector<HTMLButtonElement>('#prestamo-origen')!
    await act(async () => select.click())
    const opcionPrestamo = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')][1]!
    await act(async () => opcionPrestamo.click())
    expect(contenedor.querySelector('[aria-label^="Número de cuotas"]')).toBeNull()
    expect(contenedor.textContent).toContain('Cuotas disponibles solo con tarjeta de crédito.')

    await act(async () => select.click())
    const opcionSinPrestamo = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')][0]!
    await act(async () => opcionSinPrestamo.click())
    const registrar = async () => {
      await act(async () => tecla(contenedor, '5')?.click())
      await act(async () => tecla(contenedor, '000')?.click())
      await act(async () => boton(contenedor, 'Mercado')?.click())
      await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    }
    await registrar()
    await registrar()
    expect(contenedor.textContent).toContain('Posible compra duplicada')
    expect(port.registros).toHaveLength(1)

    await act(async () => boton(contenedor, 'Guardar de todas formas')?.click())
    expect(port.registros).toHaveLength(2)
  })

  it('solo muestra cuotas al elegir crédito y vuelve a una sin perder la tarjeta', async () => {
    const { controlador } = crearControladorReal(hogarDePrueba(), false)
    const { contenedor } = await montarApp({ controlador })
    expect(chipCuotas(contenedor, '3')).toBeUndefined()
    await act(async () => tecla(contenedor, '8')!.click())
    await act(async () => tecla(contenedor, '000')!.click())
    await act(async () => boton(contenedor, 'Mercado')!.click())
    await act(async () => boton(contenedor, 'Visa ••4521 (Santiago)')!.click())
    await act(async () => chipCuotas(contenedor, '3')!.click())
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra a cuotas')
    await act(async () => boton(contenedor, '1')!.click())
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
    expect(chipCuotas(contenedor, '1')?.getAttribute('aria-pressed')).toBe('true')
    expect(boton(contenedor, 'Visa ••4521 (Santiago)')?.getAttribute('aria-pressed')).toBe('true')
    expect(contenedor.querySelector<HTMLInputElement>('#monto-input')?.value).toBe('8.000')
    expect(boton(contenedor, 'Mercado')?.getAttribute('aria-pressed')).toBe('true')
  })

  it('calcula desglose real sin doble conteo en Compra a cuotas y maneja desglose null sin decir "Sin tasa"', async () => {
    const { controlador, port } = crearControladorReal(hogarDePrueba())
    const { contenedor } = await montarApp({ controlador })

    await act(async () => boton(contenedor, 'Visa ••4521 (Santiago)')!.click())
    await act(async () => chipCuotas(contenedor, '3')?.click())
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra a cuotas')
    expect(contenedor.textContent).not.toContain('Sin tasa configurada')
    expect(contenedor.textContent).toContain('28,32 % E.A.')

    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#monto-cuotas-input')!, '300000'))
    expect(contenedor.textContent).toContain('3 cuotas de $100.000')
    expect(contenedor.textContent).toContain('$12.598')

    await act(async () => boton(contenedor, 'Otro')?.click())
    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#cuotas-personalizadas')!, '4'))
    expect(contenedor.textContent).toContain('4 cuotas de $75.000')

    await act(async () => boton(contenedor, 'Mercado')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(port.pendientes.size).toBe(1)
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')
    expect(contenedor.textContent).toContain('Ver cuotas')
  })

  it('escanea QR DIAN real (Formato 1, Duplicado y Formato 2 solo URL)', async () => {
    const { controlador } = crearControladorReal(hogarDePrueba())
    const { contenedor } = await montarApp({ rutaInicial: '/compra/escanear', controlador })

    const qrCampos = `NumFac: FE99\nFecFac: 2026-11-22\nNitFac: 890900608\nValIva: 13571\nValTolFac: 85000\nCUFE: ${CUFE_VALIDO}\nhttps://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${CUFE_VALIDO}`
    await act(async () => escribir(contenedor.querySelector<HTMLTextAreaElement>('#qr-texto-manual')!, qrCampos))
    await act(async () => boton(contenedor, 'Leer contenido QR localmente')?.click())

    expect(contenedor.textContent).toContain('Almacenes Éxito')
    expect(contenedor.textContent).toContain('$13.571')
    expect(boton(contenedor, 'Mercado')?.getAttribute('aria-pressed')).toBe('true')
    const linkDian = [...contenedor.querySelectorAll<HTMLAnchorElement>('a')].find((a) => a.textContent?.includes('Verificar en la DIAN'))
    expect(linkDian?.getAttribute('rel')).toBe('noopener noreferrer')

    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra rápida')

    await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/compra/escanear"]')?.click())
    await act(async () => escribir(contenedor.querySelector<HTMLTextAreaElement>('#qr-texto-manual')!, qrCampos))
    await act(async () => boton(contenedor, 'Leer contenido QR localmente')?.click())
    expect(contenedor.textContent).toContain('Ya hay una compra guardada en el hogar o en tus personales.')

    await act(async () => boton(contenedor, 'Escanear otra factura')?.click())
    await act(async () => escribir(contenedor.querySelector<HTMLTextAreaElement>('#qr-texto-manual')!, `https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${CUFE_URL}`))
    await act(async () => boton(contenedor, 'Leer contenido QR localmente')?.click())
    expect(contenedor.textContent).toContain('QR solo con URL')
    expect(contenedor.querySelector<HTMLInputElement>('#url-cufe')?.value).toBe(CUFE_URL)
  })

  it('abre la cámara y decodifica el QR con jsqr cuando falta BarcodeDetector (iOS Safari)', async () => {
    const { controlador } = crearControladorReal(hogarDePrueba())
    const stopTrack = vi.fn()
    const mediaStream = { getTracks: () => [{ stop: stopTrack }] }
    const getUserMedia = vi.fn(async () => mediaStream)
    vi.stubGlobal('BarcodeDetector', undefined)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    })

    const ctxSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({
        data: new Uint8ClampedArray(640 * 480 * 4),
        width: 640,
        height: 480,
      })),
    } as unknown as CanvasRenderingContext2D)
    const playSpy = vi.spyOn(HTMLVideoElement.prototype, 'play').mockResolvedValue(undefined)

    const qrCampos = `NumFac: FE99\nFecFac: 2026-11-22\nNitFac: 890900608\nValIva: 13571\nValTolFac: 85000\nCUFE: ${CUFE_VALIDO}`
    mockJsQr.mockReturnValue({ data: qrCampos })

    try {
      const { contenedor } = await montarApp({ controlador, rutaInicial: '/compra/escanear' })
      expect(getUserMedia).toHaveBeenCalledTimes(1)
      const video = contenedor.querySelector('video')
      expect(video).not.toBeNull()
      expect(video?.srcObject).toBe(mediaStream)
      if (video) {
        Object.defineProperty(video, 'readyState', { configurable: true, value: 4 })
        Object.defineProperty(video, 'videoWidth', { configurable: true, value: 640 })
        Object.defineProperty(video, 'videoHeight', { configurable: true, value: 480 })
      }

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 350))
      })

      expect(mockJsQr).toHaveBeenCalled()
      expect(contenedor.textContent).toContain('Precargado para confirmar')
      expect(contenedor.textContent).toContain('Almacenes Éxito')
      expect(stopTrack).toHaveBeenCalled()
    } finally {
      mockJsQr.mockReset()
      ctxSpy.mockRestore()
      playSpy.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('muestra cards deslizables de métodos de pago y comercios con marca que sugieren categoría', async () => {
    const port = new PuertoEnMemoria({
      ...CATALOGO_PRUEBA,
      medios: [
        { tipo: 'medio', id: '018f4a1e-0000-7000-8000-000000000210', nombre: 'Bancolombia', ambito: null },
        { tipo: 'medio', id: '018f4a1e-0000-7000-8000-000000000211', nombre: 'Bre-B', ambito: null },
        { tipo: 'medio', id: '018f4a1e-0000-7000-8000-000000000212', nombre: 'Efectivo', ambito: null },
      ],
    })
    const controlador = crearControladorCompraRapida({
      port,
      alcance: { hogarId: hogarDePrueba().id, miembroId: hogarDePrueba().miembroActual.id },
      ahora: () => new Date('2026-11-22T15:00:00Z'),
      nuevoId: () => '018f4a1e-0000-7000-8000-000000000901',
      programar: () => {},
    })
    const { contenedor } = await montarApp({ controlador })

    const carruselMedios = contenedor.querySelector('[aria-label="Elegir medio de pago"]')
    expect(carruselMedios?.className).toContain('hogar-carrusel')
    expect(boton(contenedor, 'Bancolombia')).toBeDefined()
    expect(boton(contenedor, 'Bre-B')).toBeDefined()
    await act(async () => boton(contenedor, 'Bre-B')?.click())
    expect(boton(contenedor, 'Bre-B')?.getAttribute('aria-pressed')).toBe('true')

    const carruselComercios = contenedor.querySelector('[aria-label="Comercios frecuentes"]')
    expect(carruselComercios?.className).toContain('hogar-carrusel')
    await act(async () => boton(contenedor, 'D1')?.click())
    expect(boton(contenedor, 'D1')?.getAttribute('aria-pressed')).toBe('true')
    expect(contenedor.querySelector('#nota-compra')).toBeNull()
    expect(boton(contenedor, 'Mercado')?.getAttribute('aria-pressed')).toBe('true')

    // Permite desmarcar la categoría seleccionada tocándola de nuevo
    await act(async () => boton(contenedor, 'Mercado')?.click())
    expect(boton(contenedor, 'Mercado')?.getAttribute('aria-pressed')).toBe('false')
  })

  it('combina comercio con comentario opcional y muestra comentarios rápidos por categoría', async () => {
    const port = new PuertoEnMemoria({
      ...CATALOGO_PRUEBA,
      comentariosRapidos: [
        {
          id: '018f4a1e-0000-7000-8000-000000000501',
          categoriaId: '018f4a1e-0000-7000-8000-000000000103',
          texto: 'Tanqueada moto',
        },
      ],
    })
    const controlador = crearControladorCompraRapida({
      port,
      alcance: { hogarId: hogarDePrueba().id, miembroId: hogarDePrueba().miembroActual.id },
      ahora: () => new Date('2026-11-22T15:00:00Z'),
      nuevoId: () => '018f4a1e-0000-7000-8000-000000000905',
      programar: () => {},
    })
    const { contenedor } = await montarApp({ controlador })

    await act(async () => boton(contenedor, 'Uber')?.click())
    expect(contenedor.querySelector('#nota-compra')).toBeNull()
    expect(boton(contenedor, 'Transporte')?.getAttribute('aria-pressed')).toBe('true')

    const chipComentario = boton(contenedor, 'Tanqueada moto')
    expect(chipComentario).toBeDefined()
    await act(async () => chipComentario?.click())
    expect(chipComentario?.getAttribute('aria-pressed')).toBe('true')

    await act(async () => tecla(contenedor, '2')?.click())
    await act(async () => tecla(contenedor, '0')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())

    const compra = port.registros[0]!
    expect(compra.descripcion).toBe('Uber · Tanqueada moto')
  })

  it('contiene nombres largos de categorías y selector de ámbito sin desbordar las celdas', async () => {
    const port = new PuertoEnMemoria({
      ...CATALOGO_PRUEBA,
      categorias: [
        { id: '018f4a1e-0000-7000-8000-000000000101', nombre: 'Hogar', icono: 'hogar', orden: 1 },
        { id: '018f4a1e-0000-7000-8000-000000000102', nombre: 'Entretenimiento', icono: 'entretenimiento', orden: 2 },
      ],
    })
    const controlador = crearControladorCompraRapida({
      port,
      alcance: { hogarId: hogarDePrueba().id, miembroId: hogarDePrueba().miembroActual.id },
      ahora: () => new Date('2026-11-22T15:00:00Z'),
      nuevoId: () => '018f4a1e-0000-7000-8000-000000000902',
      programar: () => {},
    })
    const { contenedor } = await montarApp({ controlador })

    const btnLargo = boton(contenedor, 'Entretenimiento')
    expect(btnLargo).toBeDefined()
    expect(btnLargo?.className).toContain('flex-col')
    expect(btnLargo?.className).toContain('min-w-0')
    expect(btnLargo?.className).toContain('overflow-hidden')

    const btnAmbito = boton(contenedor, 'Personal')
    expect(btnAmbito?.className).toContain('min-w-0')
    expect(
      [...(btnAmbito?.querySelectorAll('span') ?? [])].some((span) =>
        span.className.includes('truncate'),
      ),
    ).toBe(true)
  })

  it('abre el comentario en una hoja inferior con su nombre accesible y sin recortarse', async () => {
    const { controlador } = crearControladorReal(hogarDePrueba())
    const { contenedor } = await montarApp({ controlador })

    const btnComentario = contenedor.querySelector<HTMLButtonElement>(
      'button[aria-haspopup="dialog"]',
    )!
    expect(btnComentario).not.toBeNull()
    expect(btnComentario.getAttribute('aria-expanded')).toBe('false')
    expect(contenedor.querySelector('main #nota-compra')).toBeNull()
    expect(document.querySelector('[role="dialog"]')).toBeNull()

    await act(async () => btnComentario.click())
    expect(btnComentario.getAttribute('aria-expanded')).toBe('true')

    const dialogo = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialogo).not.toBeNull()
    expect(dialogo.getAttribute('aria-modal')).toBe('true')
    const tituloId = dialogo.getAttribute('aria-labelledby')!
    expect(document.getElementById(tituloId)?.textContent).toBe('Comentario y fecha')
    expect(dialogo.querySelector('#nota-compra')).not.toBeNull()
    expect(contenedor.querySelector('main #nota-compra')).toBeNull()

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(document.activeElement?.id).toBe('nota-compra')

    const listo = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Listo',
    )
    await act(async () => listo?.click())
    expect(btnComentario.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('[data-estado="cerrando"]')).not.toBeNull()
  })

  it('permite elegir quién pagó en hogar con varios miembros activos y enlaza a crear método si falta', async () => {
    const santiago = { id: '018f4a1e-0000-7000-8000-0000000000a1', nombre: 'Santiago', rol: 'admin' as const, activo: true }
    const sofia = { id: '018f4a1e-0000-7000-8000-0000000000a2', nombre: 'Sofía', rol: 'miembro' as const, activo: true }
    const hogarDos: Hogar = { id: '018f4a1e-0000-7000-8000-000000000001', nombre: 'Casa', miembroActual: santiago, miembros: [santiago, sofia] }
    const catalogoConSofia: CatalogoCompra = {
      ...CATALOGO_PRUEBA,
      medios: [
        { tipo: 'medio', id: '018f4a1e-0000-7000-8000-000000000211', nombre: 'Nequi Santiago', ambito: null, ownerMiembroId: santiago.id },
        { tipo: 'medio', id: '018f4a1e-0000-7000-8000-000000000212', nombre: 'Efectivo Sofía', ambito: null, ownerMiembroId: sofia.id },
      ],
    }
    const port = new PuertoEnMemoria(catalogoConSofia)
    const controlador = crearControladorCompraRapida({
      port,
      alcance: { hogarId: hogarDos.id, miembroId: santiago.id },
      ahora: () => new Date('2026-11-22T15:00:00Z'),
      nuevoId: () => '018f4a1e-0000-7000-8000-000000000991',
      programar: () => {},
    })
    const { contenedor } = await montarApp({ controlador, hogar: hogarDos })

    const grupoPagador = contenedor.querySelector('[role="group"][aria-label="¿Quién pagó?"]')
    expect(grupoPagador).not.toBeNull()
    // The label and the chips share one row: the label no longer takes its own line.
    const etiquetaPagador = grupoPagador?.querySelector('[data-etiqueta-pagador]')
    expect(etiquetaPagador?.textContent).toBe('¿Quién pagó?')
    expect(etiquetaPagador?.className).not.toContain('basis-full')
    expect(etiquetaPagador?.nextElementSibling?.querySelector('button[aria-label="Sofía"]')).not.toBeNull()
    const btnSofia = [...(grupoPagador?.querySelectorAll('button') ?? [])].find(
      (b) => b.getAttribute('aria-label') === 'Sofía',
    )
    await act(async () => btnSofia?.click())
    expect(btnSofia?.getAttribute('aria-pressed')).toBe('true')

    await act(async () => boton(contenedor, 'Mercado')?.click())
    await act(async () => tecla(contenedor, '1')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')?.click())
    expect(port.registros[0]?.medioId).toBe('018f4a1e-0000-7000-8000-000000000212')
  })

  it('bloquea teclado nativo en el campo monto principal y refresca catálogo silenciosamente sin borrar el borrador', async () => {
    const { controlador, port } = crearControladorReal(hogarDePrueba())
    const cargarEspia = vi.spyOn(controlador, 'cargar')
    const { contenedor } = await montarApp({ controlador })

    const montoInput = contenedor.querySelector<HTMLInputElement>('#monto-input')!
    expect(montoInput.readOnly).toBe(true)
    expect(montoInput.inputMode).toBe('none')
    expect(montoInput.tabIndex).toBe(-1)
    expect(montoInput.className).toContain('pointer-events-none')

    await act(async () => tecla(contenedor, '4')?.click())
    await act(async () => tecla(contenedor, '5')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => boton(contenedor, 'Mercado')?.click())
    // The "$" is the display prefix, outside the field (S10.2).
    expect(montoInput.value).toBe('45.000')

    vi.spyOn(port, 'cargarCatalogo').mockResolvedValueOnce({
      ...CATALOGO_PRUEBA,
      medios: [
        ...CATALOGO_PRUEBA.medios,
        { tipo: 'medio', id: '018f4a1e-0000-7000-8000-000000000299', nombre: 'Efectivo Nuevo', ambito: null },
      ],
    })
    await act(async () => {
      notificarCatalogoActualizado()
    })
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(cargarEspia).toHaveBeenCalledTimes(2)
    expect(contenedor.querySelector<HTMLInputElement>('#monto-input')?.value).toBe('45.000')
    expect(boton(contenedor, 'Mercado')?.getAttribute('aria-pressed')).toBe('true')
    expect(contenedor.textContent).toContain('Efectivo Nuevo')
  })
})

describe('Tarjeta del monto sin hero (S10.4)', () => {
  it('deja un solo chip en la cabecera, el monto en 48px con línea de tinta y el comentario como meta', async () => {
    const port = new PuertoEnMemoria({
      ...CATALOGO_PRUEBA,
      comentariosRapidos: [
        {
          id: '018f4a1e-0000-7000-8000-000000000502',
          categoriaId: '018f4a1e-0000-7000-8000-000000000103',
          texto: 'Tanqueada moto',
        },
      ],
    })
    const controlador = crearControladorCompraRapida({
      port,
      alcance: { hogarId: hogarDePrueba().id, miembroId: hogarDePrueba().miembroActual.id },
      ahora: () => new Date('2026-11-22T15:00:00Z'),
      nuevoId: () => '018f4a1e-0000-7000-8000-000000000906',
      programar: () => {},
    })
    const { contenedor } = await montarApp({ controlador })

    // Compra rápida no lleva superficie de marca: su firma son las tarjetas.
    expect(contenedor.querySelector('.superficie-marca')).toBeNull()

    await act(async () => boton(contenedor, 'Uber')?.click())
    await act(async () => tecla(contenedor, '2')?.click())
    await act(async () => tecla(contenedor, '000')?.click())
    await act(async () => boton(contenedor, 'Tanqueada moto')?.click())

    const seccion = contenedor.querySelector('section[aria-labelledby="monto-heading"]')!
    const cabecera = seccion.querySelector<HTMLElement>('[data-cabecera-monto]')!
    expect(cabecera.textContent).toContain('Monto')
    expect(cabecera.textContent).not.toContain('Tanqueada moto')
    // Un único chip (cuotas o Contado) en la cabecera.
    expect(cabecera.querySelectorAll('[data-chip]')).toHaveLength(1)

    const meta = seccion.querySelector<HTMLElement>('[data-meta-monto]')!
    expect(meta.textContent).toContain('Tanqueada moto')
    expect(meta.className).toContain('truncate')

    const input = contenedor.querySelector<HTMLInputElement>('#monto-input')!
    expect(input.value).toBe('2.000')
    expect(input.className).toContain('hogar-cop-display')
    expect(input.className).toContain('text-right')

    // Keypad-driven field (PR #30): never focusable, the ink line marks the amount in progress.
    expect(input.readOnly).toBe(true)
    const linea = seccion.querySelector<HTMLElement>('[data-linea-monto]')!
    expect(linea.className).toContain('bg-hogar-primario')
    expect(linea.style.transform).toBe('scaleX(1)')
  })
  it('resolves every labelled-by reference on the QR scanner', async () => {
    const { controlador } = crearControladorReal(hogarDePrueba())
    const { contenedor } = await montarApp({ rutaInicial: '/compra/escanear', controlador })
    expect(contenedor.textContent).toContain('Leyendo QR DIAN')

    const faltantes = Array.from(contenedor.querySelectorAll('[aria-labelledby]'))
      .flatMap((nodo) => nodo.getAttribute('aria-labelledby')!.trim().split(/\s+/))
      .filter((id) => !contenedor.ownerDocument.getElementById(id))
    expect(faltantes).toEqual([])
  })

  it('D11: la tarjeta en modo libre no muestra cuotas, suma a la deuda y restablece cuotas a 1', async () => {
    const { controlador } = crearControladorLibre()
    const { contenedor } = await montarApp({ controlador })

    await act(async () => boton(contenedor, 'Visa ••4521 (Santiago)')?.click())
    expect(contenedor.querySelector('[aria-label^="Número de cuotas"]')).not.toBeNull()
    await act(async () => chipCuotas(contenedor, '3')?.click())
    expect(contenedor.querySelector('h1')?.textContent).toBe('Compra a cuotas')
    await act(async () =>
      contenedor.querySelector<HTMLAnchorElement>('a[aria-label="Volver a Compra rápida a 1 cuota"]')?.click(),
    )

    await act(async () => boton(contenedor, 'Alkosto Hogar')?.click())
    expect(contenedor.querySelector('[aria-label^="Número de cuotas"]')).toBeNull()
    expect(contenedor.textContent).toContain('Suma a la deuda de la tarjeta.')
    const cabecera = contenedor.querySelector<HTMLElement>('[data-cabecera-monto]')!
    expect(cabecera.querySelectorAll('[data-chip]')).toHaveLength(0)

    await act(async () => boton(contenedor, 'Visa ••4521 (Santiago)')?.click())
    expect(chipCuotas(contenedor, '1')?.getAttribute('aria-pressed')).toBe('true')
  })

  it('D11: /compra/cuotas no está disponible para la tarjeta en modo libre', async () => {
    const { controlador } = crearControladorLibre(TARJETA_LIBRE_ID)
    const { contenedor } = await montarApp({ controlador, rutaInicial: '/compra/cuotas' })
    expect(contenedor.textContent).toContain('Esta tarjeta no usa cuotas')
    expect(contenedor.textContent).toContain('Suma a la deuda de la tarjeta.')
    expect(contenedor.querySelector('#cuotas-personalizadas')).toBeNull()
  })

  it('D11: la compra escaneada con tarjeta libre no ofrece cuotas y avisa que suma a la deuda', async () => {
    const { controlador } = crearControladorLibre(TARJETA_LIBRE_ID)
    const { contenedor } = await montarApp({ controlador, rutaInicial: '/compra/escanear' })
    const qrCampos = `NumFac: FE98\nFecFac: 2026-11-22\nNitFac: 890900608\nValIva: 13571\nValTolFac: 85000\nCUFE: ${CUFE_VALIDO}\nhttps://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${CUFE_VALIDO}`
    await act(async () => escribir(contenedor.querySelector<HTMLTextAreaElement>('#qr-texto-manual')!, qrCampos))
    await act(async () => boton(contenedor, 'Leer contenido QR localmente')?.click())

    expect(contenedor.textContent).toContain('Suma a la deuda de la tarjeta.')
    expect(contenedor.textContent).not.toContain('Se registra en 1 cuota.')
    expect(contenedor.querySelector('[aria-label="Cuotas de la compra escaneada"]')).toBeNull()
  })
})

const TARJETA_DOLARES_ID = '018f4a1e-0000-7000-8000-000000000205'
const CATALOGO_DOLARES: CatalogoCompra = {
  ...CATALOGO_PRUEBA,
  medios: [
    ...CATALOGO_PRUEBA.medios,
    {
      tipo: 'tarjeta',
      id: TARJETA_DOLARES_ID,
      nombre: 'Alkosto dólares',
      ambito: 'hogar',
      ultimos4: '9012',
      diaCorte: 5,
      diaPago: 26,
      tasa: null,
      pagoLibre: true,
      dolares: true,
    },
  ],
}

function crearControladorDolares(medioRecordado?: string) {
  const hogar = hogarDePrueba()
  const port = new PuertoEnMemoria(CATALOGO_DOLARES)
  if (medioRecordado) {
    port.preferencias.set(`ultimo_medio_de_pago_id:${hogar.miembroActual.id}`, medioRecordado)
  }
  let seq = 0
  const controlador = crearControladorCompraRapida({
    port,
    alcance: { hogarId: hogar.id, miembroId: hogar.miembroActual.id },
    ahora: () => new Date('2026-11-22T15:00:00Z'),
    nuevoId: () => `018f4a1e-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
    programar: () => {},
  })
  return { controlador, port }
}

const segmentoMoneda = (c: HTMLElement) =>
  c.querySelector<HTMLElement>('[role="group"][aria-label="Moneda de la compra"]')
const botonSegmento = (c: HTMLElement, texto: string) =>
  [...(segmentoMoneda(c)?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
    (b) => b.textContent === texto,
  )

describe('Compra rápida con tarjeta en dólares (D10)', () => {
  it('D10: el segmento aparece bajo la tarjeta, empieza en Pesos y solo ofrece dólares con esa tarjeta', async () => {
    const { controlador } = crearControladorDolares()
    const { contenedor } = await montarApp({ controlador })
    await act(async () => boton(contenedor, 'Alkosto dólares')!.click())

    const segmento = segmentoMoneda(contenedor)!
    expect(segmento).not.toBeNull()
    expect(contenedor.querySelector('[aria-labelledby="medio-heading"]')!.contains(segmento)).toBe(true)
    expect(botonSegmento(contenedor, 'Pesos')!.getAttribute('aria-pressed')).toBe('true')
    expect(contenedor.querySelector('#valor-dolares')).toBeNull()
    expect(contenedor.querySelector('[aria-label^="Número de cuotas"]')).toBeNull()

    await act(async () => botonSegmento(contenedor, 'Dólares')!.click())
    expect(contenedor.querySelector('#valor-dolares')).not.toBeNull()
    expect(contenedor.textContent).toContain('Sube la deuda en dólares. En Gastos cuenta en pesos.')
    expect(contenedor.textContent).not.toContain('Suma a la deuda de la tarjeta.')
    expect(contenedor.querySelector('[aria-label^="Número de cuotas"]')).toBeNull()

    await act(async () => boton(contenedor, 'Visa ••4521 (Santiago)')!.click())
    expect(segmentoMoneda(contenedor)).toBeNull()
    expect(contenedor.querySelector('#valor-dolares')).toBeNull()
  })

  it('D10: guarda la compra con sus dos números y vuelve a Pesos', async () => {
    const { controlador, port } = crearControladorDolares(TARJETA_DOLARES_ID)
    const { contenedor } = await montarApp({ controlador })
    await act(async () => tecla(contenedor, '5')!.click())
    await act(async () => tecla(contenedor, '000')!.click())
    await act(async () => boton(contenedor, 'Mercado')!.click())
    await act(async () => botonSegmento(contenedor, 'Dólares')!.click())
    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#valor-dolares')!, '20,00'))
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.click())

    const lote = [...port.pendientes.values()].at(-1)!
    expect(lote.filas.compra?.[0]?.monto_total).toBe(5_000)
    expect(lote.filas.movimiento_divisa?.[0]).toMatchObject({
      pasivo_id: TARJETA_DOLARES_ID,
      tipo: 'compra',
      centavos: 2_000,
      monto_cop: 5_000,
    })

    expect(botonSegmento(contenedor, 'Pesos')!.getAttribute('aria-pressed')).toBe('true')
    expect(contenedor.querySelector('#valor-dolares')).toBeNull()
  })
})

describe('Compra escaneada siempre en pesos (P2)', () => {
  it('P2: con dólares escritos, la factura escaneada no guarda movimiento_divisa y conserva $85.000', async () => {
    const { controlador, port } = crearControladorDolares(TARJETA_DOLARES_ID)
    const { contenedor } = await montarApp({ controlador })
    await act(async () => botonSegmento(contenedor, 'Dólares')!.click())
    await act(async () => escribir(contenedor.querySelector<HTMLInputElement>('#valor-dolares')!, '20,00'))
    await act(async () => contenedor.querySelector<HTMLAnchorElement>('a[href="/compra/escanear"]')!.click())

    const qr = `NumFac: FE98\nFecFac: 2026-11-22\nNitFac: 890900608\nValIva: 13571\nValTolFac: 85000\nCUFE: ${CUFE_VALIDO}`
    await act(async () => escribir(contenedor.querySelector<HTMLTextAreaElement>('#qr-texto-manual')!, qr))
    await act(async () => boton(contenedor, 'Leer contenido QR localmente')!.click())
    await act(async () => boton(contenedor, 'Mercado')!.click())
    const guardar = [...contenedor.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.startsWith('Guardar factura'),
    )!
    await act(async () => guardar.click())

    const lote = [...port.pendientes.values()].at(-1)!
    expect(lote.filas.movimiento_divisa).toBeUndefined()
    expect(lote.filas.compra?.[0]?.monto_total).toBe(85_000)
  })
})


describe('Guardas del borrador en dólares (P2)', () => {
  const TARJETA_CUOTAS_DOLARES = '018f4a1e-0000-7000-8000-000000000206'
  const CATALOGO_CUOTAS_DOLARES: CatalogoCompra = {
    ...CATALOGO_PRUEBA,
    medios: [
      ...CATALOGO_PRUEBA.medios,
      {
        tipo: 'tarjeta',
        id: TARJETA_CUOTAS_DOLARES,
        nombre: 'Visa cuotas dólares',
        ambito: 'hogar',
        ultimos4: '9999',
        diaCorte: 10,
        diaPago: 20,
        tasa: { tipo: 'EA', ppm: 283200 },
        pagoLibre: false,
        dolares: true,
      },
    ],
  }

  it('P2 cuotas: guardar desde Compra a cuotas no lleva el borrador en dólares', async () => {
    const hogar = hogarDePrueba()
    const port = new PuertoEnMemoria(CATALOGO_CUOTAS_DOLARES)
    let seq = 0
    const controlador = crearControladorCompraRapida({
      port,
      alcance: { hogarId: hogar.id, miembroId: hogar.miembroActual.id },
      ahora: () => new Date('2026-11-22T15:00:00Z'),
      nuevoId: () => `018f4a1e-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
      programar: () => {},
    })
    function Precarga() {
      const { setBorrador, borrador, catalogo } = useCompraRapida()
      useEffect(() => {
        if (!catalogo) return
        setBorrador({
          ...borrador,
          ambito: 'hogar',
          medioId: TARJETA_CUOTAS_DOLARES,
          monto: 5_000,
          categoriaId: CATALOGO_PRUEBA.categorias[0]!.id,
          cuotas: 3,
          dolares: { centavos: centavosUsd(2_000) },
        })
      }, [catalogo, setBorrador])
      return null
    }
    const contenedor = document.createElement('div')
    document.body.append(contenedor)
    const raiz = createRoot(contenedor)
    raices.push(raiz)
    await act(async () => {
      raiz.render(
        <MemoryRouter initialEntries={['/compra/cuotas']}>
          <ProveedorCompraRapida hogar={hogar} crearControlador={() => controlador}>
            <Precarga />
            <PantallaCompraCuotas />
          </ProveedorCompraRapida>
        </MemoryRouter>,
      )
    })
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    await act(async () => contenedor.querySelector<HTMLButtonElement>('button[data-sin-scroll]')!.click())
    const lote = [...port.pendientes.values()].at(-1)!
    expect(lote.filas.movimiento_divisa).toBeUndefined()
  })

  it('P2 repeat: repetir una compra suelta el borrador en dólares', async () => {
    const hogar = hogarDePrueba()
    const port = new PuertoEnMemoria(CATALOGO_DOLARES)
    let seq = 0
    const controlador = crearControladorCompraRapida({
      port,
      alcance: { hogarId: hogar.id, miembroId: hogar.miembroActual.id },
      ahora: () => new Date('2026-11-22T15:00:00Z'),
      nuevoId: () => `018f4a1e-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
      programar: () => {},
    })
    const sonda: { actual: ReturnType<typeof useCompraRapida> | null } = { actual: null }
    function Sonda() {
      sonda.actual = useCompraRapida()
      return null
    }
    const contenedor = document.createElement('div')
    document.body.append(contenedor)
    const raiz = createRoot(contenedor)
    raices.push(raiz)
    await act(async () => {
      raiz.render(
        <MemoryRouter>
          <ProveedorCompraRapida hogar={hogar} crearControlador={() => controlador}>
            <Sonda />
          </ProveedorCompraRapida>
        </MemoryRouter>,
      )
    })
    await act(async () => { await Promise.resolve() })
    await act(async () => {
      sonda.actual!.setBorrador((previo) => ({ ...previo, dolares: { centavos: centavosUsd(2_000) } }))
    })
    await act(async () => {
      sonda.actual!.aplicarRecompra({ monto: 5_000, descripcion: 'Repetida' })
    })
    expect(sonda.actual!.borrador.dolares ?? null).toBeNull()
  })
})

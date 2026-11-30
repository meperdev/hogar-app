import Dexie, { type Table } from 'dexie';
import { z } from 'zod';
import type { CatalogoCompra, CodigoRechazoCompra } from '../app/compraRapida';
import type { RegistroLocal } from '../app/controladorCompraRapida';
import type { LoteCompra } from '../domain/loteCompra';
import type { FilaCompraItemLista, LoteLista } from '../domain/loteLista';

/**
 * Alcance local de la réplica. La base Dexie se abre por `(hogar_id, actor)`
 * (architecture §9.3): dos miembros en el mismo teléfono nunca comparten
 * stores y cambiar de sesión cierra la base del actor anterior.
 */
export const esquemaAlcanceActor = z.object({
  hogarId: z.uuid(),
  miembroId: z.uuid(),
});

export type AlcanceActor = z.infer<typeof esquemaAlcanceActor>;

/**
 * Preferencias locales por actor (`incluir_personales`, último medio de pago).
 * No se replican y no son datos derivados del dominio.
 */
export interface PreferenciaLocal {
  clave: string;
  valor: string;
  actualizadoEn: string;
}

/**
 * Una compra puede viajar con sus vínculos de lista de mercado; el outbox
 * conserva el sobre completo aunque el tipo base sea el de la compra.
 */
export type LoteCompraEnOutbox = LoteCompra & {
  filas: LoteCompra['filas'] & { compra_item_lista?: FilaCompraItemLista[] };
};

/**
 * Lote de compra esperando envío (`sync_push`). `creadoEn` es el ISO del reloj
 * del dispositivo: la ventana de Deshacer compara contra él. Un lote rechazado
 * por el servidor queda con `estado: 'rechazado'` y su motivo en español; el
 * lote original se conserva como evidencia. `codigo` distingue los rechazos
 * que la UI muestra de forma específica, como un vínculo a un ítem de lista ya
 * eliminado (S8).
 */
export interface EntradaOutbox {
  loteId: string;
  creadoEn: string;
  lote: LoteCompraEnOutbox;
  estado: 'pendiente' | 'rechazado';
  motivo: string | null;
  codigo?: CodigoRechazoCompra | null;
  /** Aviso de vínculos de lista descartados: ítems que no se vincularon (S8). */
  itemListaIds?: string[];
}

/**
 * Lote de la lista de mercado (`sync_push_lista`) esperando envío. Va en su
 * propia tabla porque el outbox de compra tiene otra forma y lo drena el
 * enviador de compra rápida; mezclarlos enviaría cada lote a la RPC equivocada.
 */
export interface EntradaOutboxLista {
  loteId: string;
  creadoEn: string;
  lote: LoteLista;
  estado: 'pendiente' | 'rechazado';
  motivo: string | null;
  /**
   * Se marca al empezar a enviar el lote. Un alta ya intentada no se puede
   * reescribir: el servidor pudo aplicarla aunque la respuesta se perdiera, y
   * el reenvío devolvería el recibo original con la sección vieja.
   */
  intentadoEn?: string;
}

/** Copia local del catálogo visible para el actor, para arrancar sin red. */
export interface CatalogoLocal {
  clave: string;
  valor: CatalogoCompra;
  actualizadoEn: string;
}

/**
 * Instantánea local de datos del núcleo 2 (obligaciones del mes), para abrir la
 * agenda sin red. Es una copia de lo último leído por RLS, no un outbox: los
 * pagos necesitan el bloqueo del servidor.
 */
export interface InstantaneaLocal {
  clave: string;
  valor: unknown;
  actualizadoEn: string;
}

const PREFIJO_BASE = 'hogar-app';

/**
 * Nombre estable de la base para un alcance. Valida el alcance: un id vacío o
 * mal formado nunca llega a abrir una base compartida por accidente.
 */
export function nombreBaseActor(alcance: AlcanceActor): string {
  const { hogarId, miembroId } = esquemaAlcanceActor.parse(alcance);
  return `${PREFIJO_BASE}:${hogarId}:${miembroId}`;
}

/**
 * Base Dexie de un solo actor. El constructor NO abre la base y no toca datos:
 * abrir es una decisión explícita (`abrirBaseActor` o `AdministradorBaseActor`).
 * La versión 2 agrega el espacio del núcleo 1: outbox de lotes de compra,
 * registros locales de compras guardadas y la última copia del catálogo. La
 * versión 3 agrega las instantáneas del núcleo 2 (agenda sin red). La versión 4
 * agrega el outbox de la lista de mercado; el carrito vive en `preferencias`
 * (una clave con JSON) y no necesita tabla propia.
 */
export class BaseActorDexie extends Dexie {
  declare preferencias: Table<PreferenciaLocal, string>;
  declare outbox: Table<EntradaOutbox, string>;
  declare outboxLista: Table<EntradaOutboxLista, string>;
  declare registros: Table<RegistroLocal, string>;
  declare catalogo: Table<CatalogoLocal, string>;
  declare instantaneas: Table<InstantaneaLocal, string>;

  constructor(alcance: AlcanceActor) {
    super(nombreBaseActor(alcance));
    this.version(1).stores({ preferencias: 'clave' });
    this.version(2).stores({
      preferencias: 'clave',
      outbox: 'loteId, creadoEn, estado',
      registros: 'compraId, loteId, cufe, creadoEn',
      catalogo: 'clave',
    });
    this.version(3).stores({
      preferencias: 'clave',
      outbox: 'loteId, creadoEn, estado',
      registros: 'compraId, loteId, cufe, creadoEn',
      catalogo: 'clave',
      instantaneas: 'clave',
    });
    this.version(4).stores({
      preferencias: 'clave',
      outbox: 'loteId, creadoEn, estado',
      outboxLista: 'loteId, creadoEn, estado',
      registros: 'compraId, loteId, cufe, creadoEn',
      catalogo: 'clave',
      instantaneas: 'clave',
    });
  }
}

/** Crea la base del actor sin abrirla. */
export function crearBaseActor(alcance: AlcanceActor): BaseActorDexie {
  return new BaseActorDexie(alcance);
}

/** Abre (o crea) la base del actor. */
export async function abrirBaseActor(
  alcance: AlcanceActor,
): Promise<BaseActorDexie> {
  const base = crearBaseActor(alcance);
  await base.open();
  return base;
}

/**
 * Administra la base viva de la sesión. Al abrir otro alcance cierra la base
 * anterior antes de abrir la nueva, para no mezclar actores en el mismo
 * dispositivo.
 */
export class AdministradorBaseActor {
  #actual: BaseActorDexie | null = null;

  get baseActual(): BaseActorDexie | null {
    return this.#actual;
  }

  get abierta(): boolean {
    return this.#actual?.isOpen() ?? false;
  }

  async abrir(alcance: AlcanceActor): Promise<BaseActorDexie> {
    const siguiente = crearBaseActor(alcance);

    if (this.#actual && this.#actual.name === siguiente.name) {
      siguiente.close();
      return this.#actual;
    }

    this.cerrar();
    await siguiente.open();
    this.#actual = siguiente;
    return siguiente;
  }

  cerrar(): void {
    this.#actual?.close();
    this.#actual = null;
  }
}

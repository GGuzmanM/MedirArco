/** Pie derecho (D) o izquierdo (I). */
export type Pie = 'D' | 'I'

/** Tipo de pie por la forma del arco: plano grado 3 a 1, neutro, cavo grado 1 a 3. */
export type TipoPie = 'P3' | 'P2' | 'P1' | 'N' | 'C1' | 'C2' | 'C3'

/**
 * Nombre y color de cada tipo de pie, de más plano a más cavo. Es la misma escala (y los mismos
 * colores) que usa el Visor de Pisada para elegir el tipo de pie: lo que aquí sale como
 * "Plano G2" es el "Plano G2" de allá.
 */
export const INFO_TIPO: Record<TipoPie, { nombre: string; corto: string; color: string }> = {
  P3: { nombre: 'Pie plano grado 3', corto: 'Plano G3', color: '#7b7fe0' },
  P2: { nombre: 'Pie plano grado 2', corto: 'Plano G2', color: '#3f7fd9' },
  P1: { nombre: 'Pie plano grado 1', corto: 'Plano G1', color: '#22a9c4' },
  N: { nombre: 'Pie neutro', corto: 'Neutro', color: '#2a9d62' },
  C1: { nombre: 'Pie cavo grado 1', corto: 'Cavo G1', color: '#d4a20f' },
  C2: { nombre: 'Pie cavo grado 2', corto: 'Cavo G2', color: '#e8842a' },
  C3: { nombre: 'Pie cavo grado 3', corto: 'Cavo G3', color: '#dc4f47' },
}

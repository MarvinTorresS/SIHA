/**
 * Curva y duración ÚNICAS para todas las transiciones de tamaño de Mis
 * Cursos. Si cada pieza se animara con su propio tiempo, la grilla, los
 * chips y el encabezado llegarían a destiempo y se sentiría "tosco".
 * cubic-bezier(0.2, 0, 0, 1): arranca rápido y frena suave (la curva
 * "emphasized" de Material), que se percibe natural al encoger/crecer.
 * motion-reduce: quien pidió menos movimiento en su sistema no ve animación.
 */
export const SMOOTH = "duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none"

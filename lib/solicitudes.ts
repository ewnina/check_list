/** Estados que se asignan a mano; `facturada` y `en_servicio` ya no se ofrecen (cada documento lleva su propio estado). */
export const ESTADOS_MANUALES = ["pendiente", "en_evaluacion", "evaluada", "completada", "cancelada"] as const;

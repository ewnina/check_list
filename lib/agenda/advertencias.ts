import { diaSemana } from "./fechas";

const dma = (iso: string) => iso.split("-").reverse().join("-");

/** Advertencias que no bloquean: domingos (cerrado) y sábados que terminan después de las 2:00 p. m. */
export function advertenciasDe(fechas: string[], horaFin: string | null): string[] {
  const avisos: string[] = [];

  const domingos = fechas.filter((f) => diaSemana(f) === 0);
  if (domingos.length) {
    avisos.push(
      domingos.length === 1
        ? `El ${dma(domingos[0])} es domingo (día cerrado).`
        : `${domingos.length} fechas caen en domingo (día cerrado), la primera el ${dma(domingos[0])}.`,
    );
  }

  if (horaFin && horaFin > "14:00") {
    const sabados = fechas.filter((f) => diaSemana(f) === 6);
    if (sabados.length) {
      avisos.push(
        sabados.length === 1
          ? `El ${dma(sabados[0])} es sábado y el horario termina después de las 2:00 p. m. (el sábado se trabaja de 9:00 a. m. a 2:00 p. m.).`
          : `${sabados.length} fechas caen en sábado y el horario termina después de las 2:00 p. m., la primera el ${dma(sabados[0])}.`,
      );
    }
  }

  return avisos;
}

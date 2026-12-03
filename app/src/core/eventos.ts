// Eventos y anuncios creados desde la app (pedido del dueño, 3 de diciembre de 2026). Aquí no hay pantallas
// (__tests__/eventos.test.ts): solo armar la fecha del evento en hora de Colombia y revisar lo que falta.

export interface DiaEvento { anio: number; mes: number; dia: number }

const dos = (n: number) => String(n).padStart(2, "0");

/** Día de hoy (o dentro de `masDias`) en hora de Colombia (UTC-5 todo el año). */
export function diaColombia(masDias = 0, ahora: Date = new Date()): DiaEvento {
  const b = new Date(ahora.getTime() - 5 * 3600_000 + masDias * 86_400_000);
  return { anio: b.getUTCFullYear(), mes: b.getUTCMonth() + 1, dia: b.getUTCDate() };
}

/** «dd/mm/aaaa» (o con guiones) a un día válido; null si no es una fecha real. */
export function leerDia(texto: string): DiaEvento | null {
  const m = /^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s*$/.exec(texto);
  if (!m) return null;
  const [dia, mes, anio] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? { anio, mes, dia } : null;
}

/** Inicio y fin del evento en hora de Colombia, como fechas ISO con «-05:00». */
export function inicioFin(d: DiaEvento, hora: number, minuto: number, duracionHoras: number): { inicio: string; fin: string } {
  const inicio = `${d.anio}-${dos(d.mes)}-${dos(d.dia)}T${dos(hora)}:${dos(minuto)}:00-05:00`;
  const fin = new Date(new Date(inicio).getTime() + duracionHoras * 3600_000);
  const f = new Date(fin.getTime() - 5 * 3600_000);
  return { inicio, fin: `${f.getUTCFullYear()}-${dos(f.getUTCMonth() + 1)}-${dos(f.getUTCDate())}T${dos(f.getUTCHours())}:${dos(f.getUTCMinutes())}:00-05:00` };
}

/** Lo que falta para guardar el evento (o null si está completo). */
export function problemaEvento(e: { titulo?: string; dia: DiaEvento | null; hora: number | null }, ahora: Date = new Date()): string | null {
  if ((e.titulo ?? "").trim().length < 3) return "Escriba el nombre del evento.";
  if (!e.dia) return "Elija el día del evento (o escríbalo como día/mes/año).";
  if (e.hora === null) return "Elija la hora de inicio.";
  const hoy = diaColombia(0, ahora);
  const n = (x: DiaEvento) => x.anio * 10000 + x.mes * 100 + x.dia;
  if (n(e.dia) < n(hoy)) return "El día ya pasó: para contar un evento que ya se hizo, publique un anuncio con su foto.";
  return null;
}

/** Texto de la hora para las opciones («3 p. m.»). */
export function textoHora(h: number): string {
  if (h === 0) return "12 a. m.";
  if (h === 12) return "12 m.";
  return h < 12 ? `${h} a. m.` : `${h - 12} p. m.`;
}

/** Ruta de la imagen de un anuncio en el espacio «anuncios» (la misma que exige el servidor, 0027). */
export const rutaImagenAnuncio = (anuncioId: string) => `anuncios/${anuncioId}.jpg`;

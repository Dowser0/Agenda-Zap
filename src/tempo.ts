import { DateTime } from "luxon";
import type { DiaSemana } from "./tipos.js";

const DIAS: readonly DiaSemana[] = [
  "seg",
  "ter",
  "qua",
  "qui",
  "sex",
  "sab",
  "dom",
];

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export function horaValida(hora: string): boolean {
  return HORA.test(hora);
}

/** "09:30" → 570 */
export function paraMinutos(hora: string): number {
  const [h = "0", m = "0"] = hora.split(":");
  return Number(h) * 60 + Number(m);
}

/** 570 → "09:30" */
export function paraHora(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function diaLocal(data: string, fuso: string): DateTime | null {
  if (!DATA.test(data)) {
    return null;
  }
  const dia = DateTime.fromISO(data, { zone: fuso });
  return dia.isValid ? dia.startOf("day") : null;
}

export function dataValida(data: string, fuso: string): boolean {
  return diaLocal(data, fuso) !== null;
}

export function diaDaSemana(data: string, fuso: string): DiaSemana | null {
  const dia = diaLocal(data, fuso);
  return dia === null ? null : (DIAS[dia.weekday - 1] ?? null);
}

/** Instante (ms desde 1970, UTC) de uma data e hora locais do negócio. */
export function instante(data: string, minutos: number, fuso: string): number {
  const dia = diaLocal(data, fuso);
  if (dia === null) {
    throw new Error(`Data inválida: ${data}`);
  }
  // Define a hora "de parede" (e não soma minutos ao início do dia), para dar
  // certo também nos dias de mudança de horário de verão.
  return dia
    .set({ hour: Math.floor(minutos / 60), minute: minutos % 60 })
    .toMillis();
}

/** Data e hora locais do negócio para um instante. */
export function local(
  ms: number,
  fuso: string,
): { data: string; hora: string; dataBr: string } {
  const dt = DateTime.fromMillis(ms, { zone: fuso });
  return {
    data: dt.toFormat("yyyy-MM-dd"),
    hora: dt.toFormat("HH:mm"),
    dataBr: dt.toFormat("dd/MM/yyyy"),
  };
}

/** Diferença em dias de calendário locais entre duas datas "aaaa-mm-dd". */
export function diasEntre(de: string, ate: string, fuso: string): number {
  const a = diaLocal(de, fuso);
  const b = diaLocal(ate, fuso);
  if (a === null || b === null) {
    throw new Error("Data inválida");
  }
  return Math.round(b.diff(a, "days").days);
}

/** Início do dia seguinte, em ms. */
export function inicioDoDiaSeguinte(data: string, fuso: string): number {
  const dia = diaLocal(data, fuso);
  if (dia === null) {
    throw new Error(`Data inválida: ${data}`);
  }
  return dia.plus({ days: 1 }).toMillis();
}

/** "2026-12-31" + 1 → "2027-01-01" */
export function somarDias(data: string, dias: number, fuso: string): string {
  const dia = diaLocal(data, fuso);
  if (dia === null) {
    throw new Error(`Data inválida: ${data}`);
  }
  return dia.plus({ days: dias }).toFormat("yyyy-MM-dd");
}

import type { Resultado } from "./resultado.js";

export function validarNomeServico(_nome: string): Resultado<string> {
  throw new Error("não implementado");
}

export function validarDuracao(_minutos: number): Resultado<number> {
  throw new Error("não implementado");
}

export function validarNomeCliente(_nome: string): Resultado<string> {
  throw new Error("não implementado");
}

export function normalizarWhatsApp(_numero: string): Resultado<string> {
  throw new Error("não implementado");
}

import { falha, sucesso, type Resultado } from "./resultado.js";

/** 4500 → "R$ 45,00"; 1000000 → "R$ 10.000,00" */
export function formatarReais(centavos: number): string {
  const reais = Math.floor(centavos / 100);
  const resto = String(centavos % 100).padStart(2, "0");
  const milhares = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${milhares},${resto}`;
}

/** Preço em reais (ex.: 45 ou 32.5) → centavos inteiros. */
export function validarPreco(reais: number): Resultado<number> {
  const erro = "Preço deve ser entre R$ 1,00 e R$ 10.000,00";
  if (!Number.isFinite(reais)) {
    return falha(erro);
  }
  const centavos = Math.round(reais * 100);
  // Mais de 2 casas decimais (ex.: 45,555) não é um valor em reais.
  if (Math.abs(centavos - reais * 100) > 1e-6) {
    return falha(erro);
  }
  if (centavos < 100 || centavos > 1_000_000) {
    return falha(erro);
  }
  return sucesso(centavos);
}

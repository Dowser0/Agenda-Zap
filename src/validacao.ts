import { falha, sucesso, type Resultado } from "./resultado.js";

const DDDS_VALIDOS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35,
  37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64,
  65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88,
  89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

/** Conta caracteres como a pessoa vê (um emoji simples conta como um). */
function tamanho(texto: string): number {
  return Array.from(texto).length;
}

function validarTexto(
  texto: string,
  maximo: number,
  erro: string,
): Resultado<string> {
  const limpo = texto.trim();
  if (limpo.length === 0 || tamanho(limpo) > maximo) {
    return falha(erro);
  }
  return sucesso(limpo);
}

export function validarNomeServico(nome: string): Resultado<string> {
  return validarTexto(nome, 60, "Nome deve ter entre 1 e 60 caracteres");
}

// eslint-disable-next-line no-control-regex -- é justamente o que queremos detectar
const CONTROLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const LINK =
  /https?:|www\.|[a-z0-9-]+\.(com|net|org|br|io|me|ly|xyz|info|link|app|site|online|top|shop|click)\b/i;

export function validarNomeCliente(nome: string): Resultado<string> {
  // O nome vai dentro da mensagem de WhatsApp: links e quebras de linha
  // permitiriam usar o número do negócio para mandar golpe a outras pessoas.
  if (CONTROLE.test(nome) || LINK.test(nome)) {
    return falha("O nome não pode ter links nem quebras de linha");
  }
  return validarTexto(nome, 80, "Informe seu nome (até 80 caracteres)");
}

export function validarDuracao(minutos: number): Resultado<number> {
  if (!Number.isInteger(minutos) || minutos < 5 || minutos > 480) {
    return falha("Duração deve ser um número inteiro entre 5 e 480 minutos");
  }
  return sucesso(minutos);
}

/**
 * Aceita números brasileiros escritos de vários jeitos e devolve no formato
 * internacional (+55DDDNÚMERO), que é o que o WhatsApp usa.
 */
export function normalizarWhatsApp(numero: string): Resultado<string> {
  const invalido = falha<string>("Número de WhatsApp inválido");
  const texto = numero.trim();
  if (!/^\+?[\d\s().-]+$/.test(texto)) {
    return invalido;
  }
  let digitos = texto.replace(/\D/g, "");
  const temPais =
    digitos.startsWith("55") &&
    (digitos.length === 12 || digitos.length === 13);
  if (texto.startsWith("+") && !temPais) {
    return invalido;
  }
  if (temPais) {
    digitos = digitos.slice(2);
  }
  const ddd = Number(digitos.slice(0, 2));
  const local = digitos.slice(2);
  const celular = /^9\d{8}$/.test(local);
  const fixo = /^[2-5]\d{7}$/.test(local);
  if (!DDDS_VALIDOS.has(ddd) || !(celular || fixo)) {
    return invalido;
  }
  return sucesso(`+55${digitos}`);
}

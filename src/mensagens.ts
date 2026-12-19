import type { MensagemWhatsApp } from "./tipos.js";

/**
 * Os modelos de mensagem. No WhatsApp oficial, cada um precisa ser cadastrado
 * e aprovado na Meta com o nome "agenda_<tipo com _>" e exatamente este texto
 * (veja MODELOS-WHATSAPP.md). {{1}}, {{2}}… são trocados pelos valores.
 */
export const MODELOS = {
  confirmacao:
    "Olá, {{1}}! Seu horário na {{2}} está confirmado: {{3}} em {{4}}. Se precisar cancelar: {{5}}",
  "confirmacao-paga":
    "Olá, {{1}}! Recebemos seu pagamento de {{2}}. Seu horário na {{3}} está confirmado: {{4}} em {{5}}. Se precisar cancelar: {{6}}",
  "lembrete-24h":
    "Lembrete: você tem {{1}} na {{2}} em {{3}}. Se não puder ir, cancele aqui: {{4}}",
  "lembrete-2h":
    "Lembrete: daqui a pouco, {{1}}, você tem {{2}} na {{3}}. Se não puder ir, cancele aqui: {{4}}",
  "cancelado-cliente":
    "Cancelado: seu horário de {{1}} na {{2}} em {{3}} foi cancelado.",
  "cancelado-cliente-devolvido":
    "Cancelado. Devolvemos {{1}} no seu Pix. Seu horário de {{2}} na {{3}} em {{4}} foi cancelado.",
  "cancelado-cliente-devolucao-pendente":
    "Cancelado: seu horário de {{1}} na {{2}} em {{3}} foi cancelado. A devolução de {{4}} será feita pelo estabelecimento.",
  "cancelado-dono":
    "Seu horário foi cancelado pelo estabelecimento: {{1}} na {{2}} em {{3}}. Para remarcar, fale com {{4}}.",
  "cancelado-dono-devolvido":
    "Seu horário foi cancelado pelo estabelecimento: {{1}} na {{2}} em {{3}}. Devolvemos {{4}} no seu Pix. Para remarcar, fale com {{5}}.",
  "cancelado-dono-devolucao-pendente":
    "Seu horário foi cancelado pelo estabelecimento: {{1}} na {{2}} em {{3}}. A devolução de {{4}} será feita pelo estabelecimento. Para remarcar, fale com {{5}}.",
  "pagamento-atrasado":
    "O prazo para pagar acabou e o horário na {{1}} foi liberado. Devolvemos {{2}} no seu Pix.",
  "barbeiro-novo": "Novo agendamento: {{1}}, {{2}}, {{3}}",
  "barbeiro-novo-pago": "Novo agendamento: {{1}}, {{2}}, {{3}}, pago {{4}}",
  "barbeiro-cancelado": "Cancelado: {{1}}, {{2}}, {{3}}",
} as const;

export type TipoMensagem = keyof typeof MODELOS;

export function eTipoMensagem(tipo: string): tipo is TipoMensagem {
  return Object.hasOwn(MODELOS, tipo);
}

export function montarMensagem(
  tipo: TipoMensagem,
  parametros: string[],
): MensagemWhatsApp {
  const modelo: string = MODELOS[tipo];
  const esperados = (modelo.match(/\{\{\d+\}\}/g) ?? []).length;
  if (parametros.length !== esperados) {
    throw new Error(
      `Modelo ${tipo} espera ${String(esperados)} valores, recebeu ${String(parametros.length)}`,
    );
  }
  const texto = modelo.replace(/\{\{(\d+)\}\}/g, (_, n: string) => {
    return parametros[Number(n) - 1] ?? "";
  });
  return { tipo, texto, parametros };
}

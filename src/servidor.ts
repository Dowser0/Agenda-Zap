import { serve } from "@hono/node-server";
import { Agenda } from "./agenda.js";
import { CobradorAsaas } from "./asaas.js";
import { criarApp } from "./http.js";
import { CobradorSimulado } from "./pagamento.js";
import type { Carteiro, Cobrador } from "./tipos.js";
import { CarteiroDeTerminal, CarteiroWhatsApp } from "./whatsapp.js";

function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (valor === undefined || valor.trim() === "") {
    throw new Error(`Defina a variável de ambiente ${nome}`);
  }
  return valor;
}

const idDoNumero = process.env.WHATSAPP_ID_DO_NUMERO;
const token = process.env.WHATSAPP_TOKEN;
const carteiro: Carteiro =
  idDoNumero !== undefined && token !== undefined
    ? new CarteiroWhatsApp({ idDoNumero, token })
    : new CarteiroDeTerminal();

function opcional(nome: string): string | undefined {
  const valor = process.env[nome]?.trim();
  return valor === undefined || valor === "" ? undefined : valor;
}

const modoTeste = opcional("MODO_TESTE") === "sim";
const chaveAsaas = opcional("ASAAS_CHAVE");
let cobrador: Cobrador;
let tokenWebhook: string | undefined;
if (chaveAsaas === undefined) {
  if (!modoTeste) {
    throw new Error(
      "Defina ASAAS_CHAVE (Pix de verdade) ou MODO_TESTE=sim (Pix simulado)",
    );
  }
  cobrador = new CobradorSimulado();
  console.log("Pix SIMULADO: nenhuma cobrança de verdade será criada.");
} else {
  if (modoTeste) {
    // Com Pix de verdade, o botão "Simular pagamento" confirmaria horários
    // sem ninguém pagar.
    throw new Error("MODO_TESTE=sim não pode ser usado junto com ASAAS_CHAVE");
  }
  const urlAsaas = obrigatoria("ASAAS_URL");
  console.log(
    urlAsaas.includes("sandbox")
      ? "Pix pelo Asaas em modo de TESTE (sandbox)."
      : "Pix pelo Asaas em PRODUÇÃO (dinheiro de verdade).",
  );
  cobrador = new CobradorAsaas({
    chave: chaveAsaas,
    urlBase: urlAsaas,
    clienteId: obrigatoria("ASAAS_CLIENTE_ID"),
  });
  tokenWebhook = obrigatoria("ASAAS_TOKEN_WEBHOOK");
  if (tokenWebhook.length < 32) {
    throw new Error("ASAAS_TOKEN_WEBHOOK precisa ter pelo menos 32 caracteres");
  }
}

const whatsappBarbeiro = opcional("WHATSAPP_BARBEIRO");
const agenda = new Agenda({
  banco: process.env.BANCO ?? "agenda.db",
  relogio: { agora: () => new Date() },
  carteiro,
  negocio: {
    nome: obrigatoria("NEGOCIO_NOME"),
    telefone: obrigatoria("NEGOCIO_TELEFONE"),
    urlBase: obrigatoria("URL_BASE"),
    ...(whatsappBarbeiro === undefined ? {} : { whatsappBarbeiro }),
  },
  cobrador,
});

const senhaDono = obrigatoria("SENHA_DONO");
if (senhaDono.length < 12) {
  throw new Error("SENHA_DONO precisa ter pelo menos 12 caracteres");
}

const app = criarApp(agenda, {
  senhaDono,
  segredoSessao: obrigatoria("SEGREDO_SESSAO"),
  modoTeste,
  ...(tokenWebhook === undefined ? {} : { tokenWebhook }),
});

setInterval(() => {
  agenda.processarMensagens().catch((erro: unknown) => {
    console.error("Erro ao processar mensagens", erro);
  });
}, 60_000);

const porta = Number(process.env.PORTA ?? "3000");
serve({ fetch: app.fetch, port: porta });
console.log(`Agenda Zap rodando na porta ${String(porta)}`);

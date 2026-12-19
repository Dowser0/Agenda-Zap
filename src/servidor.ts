import { serve } from "@hono/node-server";
import { Agenda } from "./agenda.js";
import { criarApp } from "./http.js";
import type { Carteiro } from "./tipos.js";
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

const agenda = new Agenda({
  banco: process.env.BANCO ?? "agenda.db",
  relogio: { agora: () => new Date() },
  carteiro,
  negocio: {
    nome: obrigatoria("NEGOCIO_NOME"),
    telefone: obrigatoria("NEGOCIO_TELEFONE"),
    urlBase: obrigatoria("URL_BASE"),
  },
});

const senhaDono = obrigatoria("SENHA_DONO");
if (senhaDono.length < 12) {
  throw new Error("SENHA_DONO precisa ter pelo menos 12 caracteres");
}

const app = criarApp(agenda, {
  senhaDono,
  segredoSessao: obrigatoria("SEGREDO_SESSAO"),
});

setInterval(() => {
  agenda.processarMensagens().catch((erro: unknown) => {
    console.error("Erro ao processar mensagens", erro);
  });
}, 60_000);

const porta = Number(process.env.PORTA ?? "3000");
serve({ fetch: app.fetch, port: porta });
console.log(`Agenda Zap rodando na porta ${String(porta)}`);

import { describe, expect, test } from "vitest";
import { CobradorAsaas, lerAvisoAsaas } from "../src/asaas.js";
import { criarApp } from "../src/http.js";
import { CobradorSimulado } from "../src/pagamento.js";
import { CarteiroWhatsApp } from "../src/whatsapp.js";
import { criarCenario } from "./ajuda.js";

interface Chamada {
  url: string;
  metodo: string;
  cabecalhos: Record<string, string>;
  corpo: unknown;
}

function buscarFalso(respostas: { status: number; corpo: unknown }[]) {
  const chamadas: Chamada[] = [];
  const buscar = ((url: string, init?: RequestInit) => {
    const cabecalhos: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => {
      cabecalhos[k] = v;
    });
    chamadas.push({
      url,
      metodo: init?.method ?? "GET",
      cabecalhos,
      corpo:
        typeof init?.body === "string"
          ? (JSON.parse(init.body) as unknown)
          : null,
    });
    const r = respostas.shift() ?? { status: 200, corpo: {} };
    return Promise.resolve(
      new Response(JSON.stringify(r.corpo), { status: r.status }),
    );
  }) as typeof fetch;
  return { buscar, chamadas };
}

const CHAVE = "$aact_chave_secreta_de_teste_123";
const TOKEN_META = "EAAG-token-secreto-da-meta";

describe("C77 — WhatsApp oficial (Meta) com modelos aprovados", () => {
  test("manda o modelo certo, em português, com os valores na ordem", async () => {
    const { buscar, chamadas } = buscarFalso([{ status: 200, corpo: {} }]);
    const carteiro = new CarteiroWhatsApp({
      idDoNumero: "1234567890",
      token: TOKEN_META,
      buscar,
    });
    await carteiro.enviar("+5511912345678", {
      tipo: "confirmacao",
      texto: "Olá, João! ...",
      parametros: ["João", "Barbearia do Zé", "Corte"],
    });
    expect(chamadas).toHaveLength(1);
    const c = chamadas[0];
    expect(c?.url).toMatch(
      /^https:\/\/graph\.facebook\.com\/v\d+\.\d+\/1234567890\/messages$/,
    );
    expect(c?.metodo).toBe("POST");
    expect(c?.cabecalhos.authorization).toBe(`Bearer ${TOKEN_META}`);
    expect(c?.corpo).toEqual({
      messaging_product: "whatsapp",
      to: "5511912345678",
      type: "template",
      template: {
        name: "agenda_confirmacao",
        language: { code: "pt_BR" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "João" },
              { type: "text", text: "Barbearia do Zé" },
              { type: "text", text: "Corte" },
            ],
          },
        ],
      },
    });
  });

  test("tipo com hífen vira nome de modelo com sublinhado", async () => {
    const { buscar, chamadas } = buscarFalso([{ status: 200, corpo: {} }]);
    const carteiro = new CarteiroWhatsApp({
      idDoNumero: "1",
      token: TOKEN_META,
      buscar,
    });
    await carteiro.enviar("+5511912345678", {
      tipo: "lembrete-24h",
      texto: "x",
      parametros: ["a"],
    });
    expect(
      (chamadas[0]?.corpo as { template: { name: string } }).template.name,
    ).toBe("agenda_lembrete_24h");
  });

  test("C79 — se a Meta recusar, dá erro (para tentar de novo) sem mostrar o token", async () => {
    const { buscar } = buscarFalso([
      { status: 400, corpo: { error: { message: "Template não aprovado" } } },
    ]);
    const carteiro = new CarteiroWhatsApp({
      idDoNumero: "1",
      token: TOKEN_META,
      buscar,
    });
    const erro = await carteiro
      .enviar("+5511912345678", {
        tipo: "confirmacao",
        texto: "x",
        parametros: ["a"],
      })
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect(erro).toBeInstanceOf(Error);
    expect(String(erro)).toContain("400");
    expect(String(erro)).not.toContain(TOKEN_META);
  });
});

describe("Pix pelo Asaas", () => {
  test("C64 — cria a cobrança Pix e busca o QR Code", async () => {
    const { buscar, chamadas } = buscarFalso([
      { status: 200, corpo: { id: "pay_123", status: "PENDING" } },
      {
        status: 200,
        corpo: {
          encodedImage: "QRBASE64",
          payload: "00020126COPIAECOLA",
          expirationDate: "2026-12-19 23:59:59",
        },
      },
    ]);
    const cobrador = new CobradorAsaas({
      chave: CHAVE,
      urlBase: "https://api-sandbox.asaas.com/v3",
      clienteId: "cus_000001",
      buscar,
    });
    const cobranca = await cobrador.criarCobranca({
      valorCentavos: 4550,
      descricao: "Corte — 21/12/2026 10:00",
      referencia: "ag-1",
      expiraEm: new Date("2026-12-19T11:15:00Z"),
    });
    expect(cobranca).toEqual({
      id: "pay_123",
      copiaECola: "00020126COPIAECOLA",
      qrCodeBase64: "QRBASE64",
    });
    expect(chamadas[0]).toMatchObject({
      url: "https://api-sandbox.asaas.com/v3/payments",
      metodo: "POST",
      corpo: {
        customer: "cus_000001",
        billingType: "PIX",
        value: 45.5,
        dueDate: "2026-12-19",
        description: "Corte — 21/12/2026 10:00",
        externalReference: "ag-1",
      },
    });
    expect(chamadas[0]?.cabecalhos.access_token).toBe(CHAVE);
    expect(chamadas[0]?.cabecalhos["user-agent"]).toBeTruthy();
    expect(chamadas[1]).toMatchObject({
      url: "https://api-sandbox.asaas.com/v3/payments/pay_123/pixQrCode",
      metodo: "GET",
    });
  });

  test("C73 — devolver chama o estorno do Asaas", async () => {
    const { buscar, chamadas } = buscarFalso([
      { status: 200, corpo: { status: "REFUNDED" } },
    ]);
    const cobrador = new CobradorAsaas({
      chave: CHAVE,
      urlBase: "https://api.asaas.com/v3/",
      clienteId: "cus_1",
      buscar,
    });
    await cobrador.devolver("pay_123");
    expect(chamadas[0]).toMatchObject({
      url: "https://api.asaas.com/v3/payments/pay_123/refund",
      metodo: "POST",
    });
  });

  test("C79 — erro do Asaas não mostra a chave", async () => {
    const { buscar } = buscarFalso([
      { status: 401, corpo: { errors: [{ description: "Chave inválida" }] } },
    ]);
    const cobrador = new CobradorAsaas({
      chave: CHAVE,
      urlBase: "https://api.asaas.com/v3",
      clienteId: "c",
      buscar,
    });
    const erro = await cobrador
      .criarCobranca({
        valorCentavos: 100,
        descricao: "x",
        referencia: "r",
        expiraEm: new Date(),
      })
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect(erro).toBeInstanceOf(Error);
    expect(String(erro)).toContain("401");
    expect(String(erro)).not.toContain(CHAVE);
  });

  test("C65 — lê o aviso de Pix recebido do Asaas", () => {
    expect(
      lerAvisoAsaas({
        id: "evt_abc",
        event: "PAYMENT_RECEIVED",
        payment: {
          id: "pay_123",
          value: 45.5,
          status: "RECEIVED",
          billingType: "PIX",
        },
      }),
    ).toEqual({
      eventoId: "evt_abc",
      cobrancaId: "pay_123",
      valorCentavos: 4550,
    });
    expect(
      lerAvisoAsaas({
        id: "evt_2",
        event: "PAYMENT_CREATED",
        payment: { id: "pay_1", value: 1 },
      }),
    ).toBeNull();
    expect(lerAvisoAsaas({ event: "PAYMENT_RECEIVED" })).toBeNull();
    expect(lerAvisoAsaas("lixo")).toBeNull();
    expect(lerAvisoAsaas(null)).toBeNull();
  });
});

describe("C67 — endereço que recebe os avisos do Asaas", () => {
  const TOKEN = "t".repeat(40);

  async function cenarioWebhook() {
    const cenario = criarCenario({ whatsappBarbeiro: "11988887777" });
    const r = cenario.agenda.cadastrarServico("Corte", 30, 45);
    if (!r.ok) {
      throw new Error(r.erro);
    }
    const reserva = await cenario.agenda.agendar({
      servicoId: r.valor.id,
      data: "2026-12-21",
      hora: "10:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    if (!reserva.ok) {
      throw new Error(reserva.erro);
    }
    const app = criarApp(cenario.agenda, {
      senhaDono: "x",
      segredoSessao: "y".repeat(32),
      tokenWebhook: TOKEN,
    });
    const avisar = (token: string | null, id = "evt_1") =>
      app.request("/api/pagamentos/asaas", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token === null ? {} : { "asaas-access-token": token }),
        },
        body: JSON.stringify({
          id,
          event: "PAYMENT_RECEIVED",
          payment: { id: "pay_1", value: 45, status: "RECEIVED" },
        }),
      });
    return { ...cenario, codigo: reserva.valor.codigo, avisar, app };
  }

  test("sem token ou com token errado: recusa e nada muda", async () => {
    const c = await cenarioWebhook();
    expect((await c.avisar(null)).status).toBe(401);
    expect((await c.avisar("errado")).status).toBe(401);
    expect(c.agenda.situacaoDaReserva(c.codigo)).toMatchObject({
      valor: { situacao: "aguardando-pagamento" },
    });
  });

  test("com o token certo: confirma; repetido não duplica", async () => {
    const c = await cenarioWebhook();
    expect((await c.avisar(TOKEN)).status).toBe(200);
    expect((await c.avisar(TOKEN)).status).toBe(200);
    expect(c.agenda.situacaoDaReserva(c.codigo)).toMatchObject({
      valor: { situacao: "confirmado" },
    });
    expect(c.carteiro.enviadas).toHaveLength(2);
  });

  test("outros eventos recebem 200 e são ignorados", async () => {
    const c = await cenarioWebhook();
    const r = await c.app.request("/api/pagamentos/asaas", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "asaas-access-token": TOKEN,
      },
      body: JSON.stringify({
        id: "e",
        event: "PAYMENT_CREATED",
        payment: { id: "pay_1", value: 45 },
      }),
    });
    expect(r.status).toBe(200);
    expect(c.carteiro.enviadas).toHaveLength(0);
  });

  test("sem token configurado, o endereço não existe", async () => {
    const { agenda } = criarCenario();
    const app = criarApp(agenda, {
      senhaDono: "x",
      segredoSessao: "y".repeat(32),
    });
    const r = await app.request("/api/pagamentos/asaas", {
      method: "POST",
      body: "{}",
    });
    expect(r.status).toBe(404);
  });
});

describe("C78 — Pix simulado para testar sem conta", () => {
  test("gera um código de mentira e uma imagem de QR Code", async () => {
    const cobrador = new CobradorSimulado();
    const a = await cobrador.criarCobranca({
      valorCentavos: 4500,
      descricao: "x",
      referencia: "r1",
      expiraEm: new Date(),
    });
    const b = await cobrador.criarCobranca({
      valorCentavos: 4500,
      descricao: "x",
      referencia: "r2",
      expiraEm: new Date(),
    });
    expect(a.id).not.toBe(b.id);
    expect(a.copiaECola).toContain("SIMULADO");
    expect(a.qrCodeBase64.length).toBeGreaterThan(20);
    await expect(cobrador.devolver(a.id)).resolves.toBeUndefined();
  });
});

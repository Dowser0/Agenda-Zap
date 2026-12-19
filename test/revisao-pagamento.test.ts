import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, test } from "vitest";
import { lerAvisoAsaas } from "../src/asaas.js";
import { codigoDoLink, criarCenario } from "./ajuda.js";

const CLIENTE = "+5511912345678";

async function reservar(c: ReturnType<typeof criarCenario>) {
  const s = c.agenda.cadastrarServico("Corte", 30, 45);
  if (!s.ok) {
    throw new Error(s.erro);
  }
  const r = await c.agenda.agendar({
    servicoId: s.valor.id,
    data: "2026-12-21",
    hora: "10:00",
    nome: "João",
    whatsapp: "11912345678",
  });
  if (!r.ok) {
    throw new Error(r.erro);
  }
  return r.valor;
}

const pagar = (c: ReturnType<typeof criarCenario>, id = "e1", valor = 4500) =>
  c.agenda.registrarPagamento({
    eventoId: id,
    cobrancaId: "pay_1",
    valorCentavos: valor,
  });

describe("Correções da revisão do pagamento", () => {
  test("C81 — devolução que não terminou aparece como pendente no painel", async () => {
    const c = criarCenario();
    await reservar(c);
    await pagar(c);
    const id = c.agenda.agendaDoDia("2026-12-21").ativos[0]?.id ?? "";
    c.cobrador.devolucaoTravada = true;
    void c.agenda.cancelarPeloDono(id);
    await Promise.resolve();
    expect(c.agenda.pendencias().devolucoesPendentes).toHaveLength(1);
  });

  test("C82 — aviso com valor zero é ignorado", async () => {
    const c = criarCenario();
    const reserva = await reservar(c);
    await pagar(c, "e0", 0);
    expect(c.agenda.pendencias().pagamentosParaRevisar).toEqual([]);
    expect(c.agenda.situacaoDaReserva(reserva.codigo)).toMatchObject({
      valor: { situacao: "aguardando-pagamento" },
    });
    expect(
      lerAvisoAsaas({
        id: "e",
        event: "PAYMENT_RECEIVED",
        payment: { id: "pay_1", value: 0 },
      }),
    ).toBeNull();
  });

  test("C83 — prazo acabou: o Pix sai do ar e o link mostra reserva encerrada", async () => {
    const c = criarCenario();
    const reserva = await reservar(c);
    c.relogio.irPara("2026-12-19T08:16");
    const link = c.agenda.consultarPeloLink(codigoDoLink(reserva.linkCancelar));
    expect(link).toMatchObject({ ok: true, valor: { cancelado: true } });
    await c.agenda.processarMensagens();
    expect(c.cobrador.canceladas).toEqual(["pay_1"]);
    expect(
      (await c.agenda.cancelarPeloLink(codigoDoLink(reserva.linkCancelar))).ok,
    ).toBe(false);
  });

  test("C84 — cliente desiste antes de pagar: libera mesmo perto do horário e o Pix sai do ar", async () => {
    const c = criarCenario({ agora: "2026-12-21T09:00" });
    const reserva = await reservar(c);
    const r = await c.agenda.cancelarPeloLink(
      codigoDoLink(reserva.linkCancelar),
    );
    expect(r.ok).toBe(true);
    expect(c.cobrador.canceladas).toEqual(["pay_1"]);
    expect(c.carteiro.enviadas).toEqual([]);
  });

  test("C85 — Pix que chega depois de cancelar: devolve e explica o motivo certo", async () => {
    const c = criarCenario();
    const reserva = await reservar(c);
    await c.agenda.cancelarPeloLink(codigoDoLink(reserva.linkCancelar));
    await pagar(c);
    expect(c.cobrador.devolucoes).toEqual(["pay_1"]);
    const msg = c.carteiro.enviadas.find((m) => m.para === CLIENTE);
    expect(msg?.texto).toContain("já tinha sido cancelada");
  });

  test("C85 — Pix atrasado e devolução recusada: cliente é avisado mesmo assim", async () => {
    const c = criarCenario();
    await reservar(c);
    c.relogio.irPara("2026-12-19T08:16");
    c.cobrador.devolucaoFalha = true;
    await pagar(c);
    const msg = c.carteiro.enviadas.find((m) => m.para === CLIENTE);
    expect(msg?.texto).toContain("será feita pelo estabelecimento");
    expect(c.agenda.pendencias().devolucoesPendentes).toHaveLength(1);
  });
});

describe("C86 — atualização de um banco antigo", () => {
  let pasta = "";
  afterEach(() => {
    if (pasta !== "") {
      rmSync(pasta, { recursive: true, force: true });
    }
  });

  test("lembretes criados antes dos modelos da Meta saem com os valores certos", async () => {
    pasta = mkdtempSync(join(tmpdir(), "agenda-"));
    const arquivo = join(pasta, "agenda.db");
    const c = criarCenario({ banco: arquivo });
    const s = c.agenda.cadastrarServico("Corte", 30);
    if (!s.ok) {
      throw new Error(s.erro);
    }
    await c.agenda.agendar({
      servicoId: s.valor.id,
      data: "2026-12-21",
      hora: "10:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    c.agenda.fechar();
    const bruto = new DatabaseSync(arquivo);
    bruto.exec("UPDATE mensagens SET parametros = '[]'");
    bruto.close();

    const depois = criarCenario({ banco: arquivo, agora: "2026-12-20T10:00" });
    await depois.agenda.processarMensagens();
    const lembrete = depois.carteiro.completas.find(
      (m) => m.tipo === "lembrete-24h",
    );
    expect(lembrete?.parametros).toHaveLength(4);
    expect(lembrete?.parametros[1]).toBe("Barbearia do Zé");
    depois.agenda.fechar();
  });
});

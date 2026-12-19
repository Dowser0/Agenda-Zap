import { describe, expect, test } from "vitest";
import { codigoDoLink, criarCenario, marcar } from "./ajuda.js";

const BARBEIRO = "+5511988887777";
const CLIENTE = "+5511912345678";

async function cenarioPago(opcoes?: {
  semBarbeiro?: boolean;
  whatsapp?: string;
}) {
  const cenario = criarCenario(
    opcoes?.semBarbeiro === true ? {} : { whatsappBarbeiro: "11988887777" },
  );
  const r = cenario.agenda.cadastrarServico("Corte", 30, 45);
  if (!r.ok) {
    throw new Error(r.erro);
  }
  const corte = r.valor.id;
  const reserva = await cenario.agenda.agendar({
    servicoId: corte,
    data: "2026-12-21",
    hora: "10:00",
    nome: "João",
    whatsapp: opcoes?.whatsapp ?? "11912345678",
  });
  if (!reserva.ok) {
    throw new Error(reserva.erro);
  }
  return { ...cenario, corte, reserva: reserva.valor };
}

function livres(
  cenario: {
    agenda: {
      horariosDoDia: (
        s: string,
        d: string,
      ) => { situacao: string; horarios?: string[] };
    };
  },
  corte: string,
): string[] {
  const dia = cenario.agenda.horariosDoDia(corte, "2026-12-21");
  return dia.horarios ?? [];
}

async function pagar(
  agenda: Awaited<ReturnType<typeof cenarioPago>>["agenda"],
  valorCentavos = 4500,
  eventoId = "evt_1",
  cobrancaId = "pay_1",
) {
  await agenda.registrarPagamento({ eventoId, cobrancaId, valorCentavos });
}

describe("Preço", () => {
  test("C62 — dono define o preço; rótulo mostra o valor", () => {
    const { agenda } = criarCenario();
    const r = agenda.cadastrarServico("Corte", 30, 45);
    expect(r.ok && r.valor.precoCentavos).toBe(4500);
    expect(r.ok && r.valor.rotulo).toBe("Corte — 30 min — R$ 45,00");
    expect(agenda.cadastrarServico("Luxo", 60, 10000).ok).toBe(true);
    expect(agenda.cadastrarServico("Mínimo", 10, 1).ok).toBe(true);
    const quebrado = agenda.cadastrarServico("Barba", 20, 32.5);
    expect(quebrado.ok && quebrado.valor.precoCentavos).toBe(3250);
  });

  test.each([0, -5, 45.555, 10000.01, 0.99, Number.NaN])(
    "C62 — preço inválido (%s) é recusado",
    (preco) => {
      const { agenda } = criarCenario();
      expect(agenda.cadastrarServico("Corte", 30, preco)).toEqual({
        ok: false,
        erro: "Preço deve ser entre R$ 1,00 e R$ 10.000,00",
      });
      expect(agenda.listarServicos()).toEqual([]);
    },
  );

  test("C62 — sem preço, o serviço continua sem cobrança antecipada", async () => {
    const { agenda, carteiro } = criarCenario();
    const r = agenda.cadastrarServico("Corte", 30);
    if (!r.ok) {
      expect.fail(r.erro);
    }
    expect(r.valor.precoCentavos).toBe(0);
    const ag = await agenda.agendar({
      servicoId: r.valor.id,
      data: "2026-12-21",
      hora: "10:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    expect(ag.ok && ag.valor.situacao).toBe("confirmado");
    expect(carteiro.enviadas).toHaveLength(1);
  });
});

describe("Reserva e pagamento", () => {
  test("C64 — confirmar gera o Pix, reserva a vaga e não manda confirmação", async () => {
    const c = await cenarioPago();
    expect(c.reserva.situacao).toBe("aguardando-pagamento");
    expect(c.reserva.pix).toMatchObject({
      copiaECola: "00020126PIXFALSO1",
      qrCodeBase64: "iVBORw0KGgo=",
      valorCentavos: 4500,
      segundosRestantes: 900,
      expiraEm: new Date("2026-12-19T11:15:00Z").toISOString(),
    });
    expect(c.cobrador.cobrancas).toHaveLength(1);
    expect(c.cobrador.cobrancas[0]).toMatchObject({
      valorCentavos: 4500,
      referencia: c.reserva.id,
    });
    expect(livres(c, c.corte)).not.toContain("10:00");
    expect(c.carteiro.enviadas).toEqual([]);
    expect(c.agenda.situacaoDaReserva(c.reserva.codigo)).toMatchObject({
      ok: true,
      valor: { situacao: "aguardando-pagamento", valorCentavos: 4500 },
    });
  });

  test("C65 — Pix pago confirma e avisa cliente e barbeiro", async () => {
    const c = await cenarioPago();
    await pagar(c.agenda);
    expect(c.agenda.situacaoDaReserva(c.reserva.codigo)).toMatchObject({
      ok: true,
      valor: { situacao: "confirmado" },
    });
    const paraCliente = c.carteiro.enviadas.filter((m) => m.para === CLIENTE);
    const paraBarbeiro = c.carteiro.enviadas.filter((m) => m.para === BARBEIRO);
    expect(paraCliente).toHaveLength(1);
    expect(paraCliente[0]?.texto).toContain("R$ 45,00");
    expect(paraCliente[0]?.texto).toContain("21/12/2026 às 10:00");
    expect(paraBarbeiro).toHaveLength(1);
    expect(paraBarbeiro[0]?.texto).toContain(
      "Novo agendamento: João, Corte, seg 21/12 às 10:00, pago R$ 45,00",
    );
    expect(c.agenda.agendaDoDia("2026-12-21").ativos).toHaveLength(1);
  });

  test("C65 — serviço sem preço também avisa o barbeiro", async () => {
    const { agenda, carteiro } = criarCenario({
      whatsappBarbeiro: "11988887777",
    });
    const r = agenda.cadastrarServico("Corte", 30);
    if (!r.ok) {
      expect.fail(r.erro);
    }
    await marcar(agenda, r.valor.id, "2026-12-21", "10:00");
    expect(carteiro.enviadas.find((m) => m.para === BARBEIRO)?.texto).toContain(
      "Novo agendamento: João, Corte, seg 21/12 às 10:00.",
    );
  });

  test("C66 — prazo acaba: libera a vaga, não confirma; Pix atrasado é devolvido", async () => {
    const c = await cenarioPago();
    c.relogio.irPara("2026-12-19T08:14");
    expect(c.agenda.situacaoDaReserva(c.reserva.codigo)).toMatchObject({
      ok: true,
      valor: { situacao: "aguardando-pagamento" },
    });
    c.relogio.irPara("2026-12-19T08:15");
    expect(c.agenda.situacaoDaReserva(c.reserva.codigo)).toMatchObject({
      ok: true,
      valor: { situacao: "expirado" },
    });
    expect(livres(c, c.corte)).toContain("10:00");
    await c.agenda.processarMensagens();
    expect(c.carteiro.enviadas).toEqual([]);

    await pagar(c.agenda);
    expect(c.cobrador.devolucoes).toEqual(["pay_1"]);
    expect(c.agenda.situacaoDaReserva(c.reserva.codigo)).toMatchObject({
      ok: true,
      valor: { situacao: "expirado" },
    });
    expect(c.carteiro.enviadas.map((m) => m.para)).toEqual([CLIENTE]);
    expect(c.carteiro.enviadas[0]?.texto).toContain("Devolvemos R$ 45,00");
  });

  test("C66 — vaga liberada pode ser marcada por outra pessoa", async () => {
    const c = await cenarioPago();
    c.relogio.irPara("2026-12-19T08:20");
    const outra = await c.agenda.agendar({
      servicoId: c.corte,
      data: "2026-12-21",
      hora: "10:00",
      nome: "Maria",
      whatsapp: "11977776666",
    });
    expect(outra.ok).toBe(true);
  });

  test("C67 — aviso repetido confirma uma vez só", async () => {
    const c = await cenarioPago();
    await pagar(c.agenda, 4500, "evt_1");
    await pagar(c.agenda, 4500, "evt_1");
    await pagar(c.agenda, 4500, "evt_2");
    expect(c.carteiro.enviadas.filter((m) => m.para === CLIENTE)).toHaveLength(
      1,
    );
    expect(c.carteiro.enviadas.filter((m) => m.para === BARBEIRO)).toHaveLength(
      1,
    );
    expect(c.cobrador.devolucoes).toEqual([]);
  });

  test("C67 — aviso de cobrança desconhecida não muda nada", async () => {
    const c = await cenarioPago();
    await pagar(c.agenda, 4500, "evt_9", "pay_inventado");
    expect(c.agenda.situacaoDaReserva(c.reserva.codigo)).toMatchObject({
      ok: true,
      valor: { situacao: "aguardando-pagamento" },
    });
  });

  test("C68 — valor diferente: não confirma e vai para revisão do dono", async () => {
    const c = await cenarioPago();
    await pagar(c.agenda, 4000);
    expect(c.agenda.situacaoDaReserva(c.reserva.codigo)).toMatchObject({
      ok: true,
      valor: { situacao: "em-revisao" },
    });
    expect(c.carteiro.enviadas).toEqual([]);
    expect(c.agenda.pendencias().pagamentosParaRevisar).toEqual([
      {
        agendamentoId: c.reserva.id,
        cliente: "João",
        esperadoCentavos: 4500,
        pagoCentavos: 4000,
      },
    ]);
    c.relogio.irPara("2026-12-19T09:00");
    expect(livres(c, c.corte)).not.toContain("10:00");
  });

  test("C70 — Pix fora do ar: nada é reservado", async () => {
    const { agenda, cobrador } = criarCenario();
    const r = agenda.cadastrarServico("Corte", 30, 45);
    if (!r.ok) {
      expect.fail(r.erro);
    }
    cobrador.foraDoAr = true;
    const ag = await agenda.agendar({
      servicoId: r.valor.id,
      data: "2026-12-21",
      hora: "10:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    expect(ag).toEqual({
      ok: false,
      erro: "Não foi possível gerar o Pix. Tente de novo.",
    });
    const dia = agenda.horariosDoDia(r.valor.id, "2026-12-21");
    expect(dia.situacao === "ok" && dia.horarios).toContain("10:00");
  });

  test("C71 — sem pagamento, sem lembrete; depois de pago, lembretes normais", async () => {
    const c = await cenarioPago();
    const ana = await c.agenda.agendar({
      servicoId: c.corte,
      data: "2026-12-22",
      hora: "10:00",
      nome: "Ana",
      whatsapp: "11955554444",
    });
    expect(ana.ok).toBe(true);
    await pagar(c.agenda); // João (pay_1) paga certo
    await pagar(c.agenda, 100, "evt_ana", "pay_2"); // Ana paga errado: fica em revisão
    const antes = c.carteiro.enviadas.length;
    c.relogio.irPara("2026-12-20T10:00");
    await c.agenda.processarMensagens();
    const lembretes = c.carteiro.enviadas.slice(antes);
    expect(lembretes.map((m) => m.para)).toEqual([CLIENTE]);
    expect(lembretes[0]?.texto).toContain("Lembrete");
    c.relogio.irPara("2026-12-21T10:00");
    await c.agenda.processarMensagens();
    c.relogio.irPara("2026-12-22T08:00");
    await c.agenda.processarMensagens();
    expect(c.carteiro.enviadas.some((m) => m.para === "+5511955554444")).toBe(
      false,
    );
  });

  test("C72 — reservas aguardando pagamento contam no limite de 3", async () => {
    const c = await cenarioPago();
    for (const dia of ["2026-12-22", "2026-12-23"]) {
      const r = await c.agenda.agendar({
        servicoId: c.corte,
        data: dia,
        hora: "10:00",
        nome: "João",
        whatsapp: "11912345678",
      });
      expect(r.ok).toBe(true);
    }
    const quarto = await c.agenda.agendar({
      servicoId: c.corte,
      data: "2026-12-24",
      hora: "10:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    expect(quarto).toEqual({
      ok: false,
      erro: "Você já tem 3 horários marcados. Cancele um para marcar outro",
    });
  });
});

describe("Cancelamento com dinheiro de volta", () => {
  test("C73 — cliente cancela com 2h ou mais: devolve e avisa os dois", async () => {
    const c = await cenarioPago();
    await pagar(c.agenda);
    const antes = c.carteiro.enviadas.length;
    const r = await c.agenda.cancelarPeloLink(
      codigoDoLink(c.reserva.linkCancelar),
    );
    expect(r.ok).toBe(true);
    expect(c.cobrador.devolucoes).toEqual(["pay_1"]);
    const novas = c.carteiro.enviadas.slice(antes);
    expect(novas.find((m) => m.para === CLIENTE)?.texto).toContain(
      "Cancelado. Devolvemos R$ 45,00 no seu Pix",
    );
    expect(novas.find((m) => m.para === BARBEIRO)?.texto).toContain(
      "Cancelado: João, Corte, seg 21/12 às 10:00",
    );
  });

  test("C74 — dono cancela: devolve tudo e avisa o cliente", async () => {
    const c = await cenarioPago();
    await pagar(c.agenda);
    const antes = c.carteiro.enviadas.length;
    expect((await c.agenda.cancelarPeloDono(c.reserva.id)).ok).toBe(true);
    expect(c.cobrador.devolucoes).toEqual(["pay_1"]);
    const cliente = c.carteiro.enviadas
      .slice(antes)
      .find((m) => m.para === CLIENTE);
    expect(cliente?.texto).toContain("cancelado pelo estabelecimento");
    expect(cliente?.texto).toContain("R$ 45,00");
  });

  test("C75 — devolução recusada: cancela mesmo assim e mostra pendência", async () => {
    const c = await cenarioPago();
    await pagar(c.agenda);
    c.cobrador.devolucaoFalha = true;
    expect((await c.agenda.cancelarPeloDono(c.reserva.id)).ok).toBe(true);
    expect(c.agenda.agendaDoDia("2026-12-21").cancelados).toHaveLength(1);
    expect(c.agenda.pendencias().devolucoesPendentes).toEqual([
      { agendamentoId: c.reserva.id, cliente: "João", valorCentavos: 4500 },
    ]);
  });
});

describe("WhatsApp do barbeiro", () => {
  test("C76 — sem número do barbeiro: só o cliente recebe e o painel avisa", async () => {
    const c = await cenarioPago({ semBarbeiro: true });
    await pagar(c.agenda);
    expect(c.carteiro.enviadas.map((m) => m.para)).toEqual([CLIENTE]);
    expect(c.agenda.pendencias().avisos).toContain(
      "Cadastre o WhatsApp do barbeiro",
    );
  });

  test("C76 — com número do barbeiro, o painel não avisa nada", async () => {
    const c = await cenarioPago();
    expect(c.agenda.pendencias().avisos).toEqual([]);
  });

  test("C77 — cada mensagem leva os valores do modelo, e o texto bate com eles", async () => {
    const c = await cenarioPago();
    await pagar(c.agenda);
    await c.agenda.cancelarPeloLink(codigoDoLink(c.reserva.linkCancelar));
    expect(c.carteiro.completas.length).toBeGreaterThanOrEqual(4);
    for (const m of c.carteiro.completas) {
      expect(m.parametros.length).toBeGreaterThan(0);
      for (const p of m.parametros) {
        expect(p.trim()).not.toBe("");
        expect(m.texto).toContain(p);
      }
    }
  });
});

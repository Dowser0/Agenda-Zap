import { describe, expect, test } from "vitest";
import type { DiaNoLink } from "../src/tipos.js";
import { codigoDoLink, criarCenario, servico } from "./ajuda.js";

function livres(dia: DiaNoLink): string[] {
  return dia.situacao === "ok" ? dia.horarios : [];
}

async function cenarioComAgendamento(agora?: string) {
  const cenario = criarCenario(agora === undefined ? {} : { agora });
  const corte = servico(cenario.agenda, "Corte", 30);
  const r = await cenario.agenda.agendar({
    servicoId: corte,
    data: "2026-12-22",
    hora: "15:00",
    nome: "João",
    whatsapp: "11912345678",
  });
  if (!r.ok) {
    throw new Error(r.erro);
  }
  return { ...cenario, corte, confirmacao: r.valor };
}

describe("Cancelar", () => {
  test("C30 — cliente cancela pelo link e o horário volta a ficar livre", async () => {
    const { agenda, carteiro, corte, confirmacao } =
      await cenarioComAgendamento();
    expect(livres(agenda.horariosDoDia(corte, "2026-12-22"))).not.toContain(
      "15:00",
    );
    const r = await agenda.cancelarPeloLink(
      codigoDoLink(confirmacao.linkCancelar),
    );
    expect(r.ok).toBe(true);
    expect(livres(agenda.horariosDoDia(corte, "2026-12-22"))).toContain(
      "15:00",
    );
    expect(
      agenda.agendaDoDia("2026-12-22").cancelados.map((a) => a.id),
    ).toEqual([confirmacao.id]);
    const ultima = carteiro.enviadas.at(-1);
    expect(ultima?.para).toBe("+5511912345678");
    expect(ultima?.texto).toContain("Cancelado");
  });

  test("C31 — link alterado ou inventado não cancela nada", async () => {
    const { agenda, confirmacao } = await cenarioComAgendamento();
    const codigo = codigoDoLink(confirmacao.linkCancelar);
    const alterado = (codigo.startsWith("A") ? "B" : "A") + codigo.slice(1);
    for (const falso of [alterado, "inventado", "", "../../admin"]) {
      expect(await agenda.cancelarPeloLink(falso)).toEqual({
        ok: false,
        erro: "Link inválido",
      });
    }
    expect(agenda.agendaDoDia("2026-12-22").ativos).toHaveLength(1);
  });

  test.each(["2026-12-22T13:01", "2026-12-22T15:00", "2026-12-22T16:00"])(
    "C32 — com menos de 2 horas (agora %s) não cancela pelo link",
    async (momento) => {
      const { agenda, relogio, confirmacao } = await cenarioComAgendamento();
      relogio.irPara(momento);
      const r = await agenda.cancelarPeloLink(
        codigoDoLink(confirmacao.linkCancelar),
      );
      expect(r).toEqual({
        ok: false,
        erro: "Para cancelar com menos de 2 horas, fale direto com o estabelecimento: +5511933334444",
      });
      expect(agenda.agendaDoDia("2026-12-22").ativos).toHaveLength(1);
    },
  );

  test("C32 — com exatamente 2 horas ainda pode cancelar", async () => {
    const { agenda, relogio, confirmacao } = await cenarioComAgendamento();
    relogio.irPara("2026-12-22T13:00");
    const r = await agenda.cancelarPeloLink(
      codigoDoLink(confirmacao.linkCancelar),
    );
    expect(r.ok).toBe(true);
  });

  test("C33 — cancelar duas vezes avisa e não manda outra mensagem", async () => {
    const { agenda, carteiro, confirmacao } = await cenarioComAgendamento();
    const codigo = codigoDoLink(confirmacao.linkCancelar);
    await agenda.cancelarPeloLink(codigo);
    const enviadas = carteiro.enviadas.length;
    expect(await agenda.cancelarPeloLink(codigo)).toEqual({
      ok: false,
      erro: "Este horário já foi cancelado",
    });
    expect(carteiro.enviadas).toHaveLength(enviadas);
  });

  test("C34 — dono cancela pelo painel e o cliente é avisado", async () => {
    const { agenda, carteiro, corte, confirmacao } =
      await cenarioComAgendamento();
    const r = await agenda.cancelarPeloDono(confirmacao.id);
    expect(r.ok).toBe(true);
    expect(carteiro.enviadas.at(-1)).toEqual({
      para: "+5511912345678",
      texto: expect.stringContaining(
        "Seu horário foi cancelado pelo estabelecimento",
      ) as string,
    });
    expect(livres(agenda.horariosDoDia(corte, "2026-12-22"))).toContain(
      "15:00",
    );
  });

  test("C34 — dono cancelar id inexistente dá erro", async () => {
    const { agenda } = await cenarioComAgendamento();
    expect((await agenda.cancelarPeloDono("nao-existe")).ok).toBe(false);
  });
});

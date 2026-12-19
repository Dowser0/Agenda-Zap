import { describe, expect, test } from "vitest";
import { criarCenario, marcar, servico } from "./ajuda.js";

const TODO_DIA = {
  seg: { abre: "06:00", fecha: "20:00" },
  ter: { abre: "06:00", fecha: "20:00" },
  qua: { abre: "06:00", fecha: "20:00" },
  qui: { abre: "06:00", fecha: "20:00" },
  sex: { abre: "06:00", fecha: "20:00" },
  sab: { abre: "06:00", fecha: "20:00" },
  dom: { abre: "06:00", fecha: "20:00" },
};

describe("Casos acrescentados depois da revisão", () => {
  test.each([
    "João\nSilva",
    "João\r",
    "João\u0007",
    "http://golpe.com",
    "Ganhe pix em www.golpe.com",
    "acesse golpe.com agora",
    "veja bit.ly/abc",
  ])("C39 — nome com quebra de linha ou link é recusado (%j)", async (nome) => {
    const { agenda, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const r = await agenda.agendar({
      servicoId: corte,
      data: "2026-12-21",
      hora: "10:00",
      nome,
      whatsapp: "11912345678",
    });
    expect(r).toEqual({
      ok: false,
      erro: "O nome não pode ter links nem quebras de linha",
    });
    expect(carteiro.enviadas).toEqual([]);
  });

  test.each(["J. R. Souza", "Ana Maria", "Zé.", "Dr. João"])(
    "C39 — nomes comuns com ponto continuam aceitos (%s)",
    async (nome) => {
      const { agenda } = criarCenario();
      const corte = servico(agenda, "Corte", 30);
      expect(
        await marcar(agenda, corte, "2026-12-21", "10:00", "11912345678", nome),
      ).toBeTypeOf("string");
    },
  );

  test("C43 — voltando 1h antes, sai só o lembrete de 2h", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-22", "15:00");
    relogio.irPara("2026-12-22T14:00");
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(2);
    expect(carteiro.enviadas[1]?.texto).toContain("daqui a pouco");
  });

  test("C44 — dono não cancela horário que já passou", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    const id = await marcar(agenda, corte, "2026-12-21", "10:00");
    relogio.irPara("2026-12-21T10:00");
    const enviadas = carteiro.enviadas.length;
    expect(await agenda.cancelarPeloDono(id)).toEqual({
      ok: false,
      erro: "Esse horário já passou",
    });
    expect(carteiro.enviadas).toHaveLength(enviadas);
  });

  test("C28 — cancelado enquanto outra mensagem é enviada: lembrete não sai", async () => {
    const { agenda, relogio, carteiro } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    carteiro.foraDoAr = true; // a confirmação fica para depois
    const id = await marcar(agenda, corte, "2026-12-22", "15:00");
    carteiro.foraDoAr = false;
    let cancelou = false;
    carteiro.aoEnviar = () => {
      if (!cancelou) {
        cancelou = true;
        void agenda.cancelarPeloDono(id);
      }
    };
    relogio.irPara("2026-12-21T15:00"); // confirmação atrasada + lembrete 24h
    await agenda.processarMensagens();
    await agenda.processarMensagens();
    const textos = carteiro.enviadas.map((m) => m.texto);
    expect(textos.some((t) => t.startsWith("Lembrete"))).toBe(false);
    expect(
      textos.some((t) => t.includes("cancelado pelo estabelecimento")),
    ).toBe(true);
  });

  test("C29 — fuso com horário de verão (Nova York, 14/03/2027)", async () => {
    const { agenda, relogio, carteiro } = criarCenario({
      fuso: "America/New_York",
      agoraExato: new Date("2027-03-01T08:00:00-05:00"),
      funcionamento: TODO_DIA,
    });
    const corte = servico(agenda, "Corte", 30);
    const dia = agenda.horariosDoDia(corte, "2027-03-14");
    expect(dia.situacao === "ok" ? dia.horarios[0] : dia.situacao).toBe(
      "06:00",
    );
    await marcar(agenda, corte, "2027-03-14", "09:00");
    expect(agenda.agendaDoDia("2027-03-14").ativos[0]?.hora).toBe("09:00");
    expect(carteiro.enviadas[0]?.texto).toContain("14/03/2027 às 09:00");
    // 2h antes = 07:00 no horário de verão (UTC−4) = 11:00 UTC.
    relogio.definir(new Date("2027-03-14T06:59:00-04:00"));
    await agenda.processarMensagens();
    const antes = carteiro.enviadas.length;
    relogio.definir(new Date("2027-03-14T07:00:00-04:00"));
    await agenda.processarMensagens();
    expect(carteiro.enviadas).toHaveLength(antes + 1);
    expect(carteiro.enviadas.at(-1)?.texto).toContain("daqui a pouco");
  });
});

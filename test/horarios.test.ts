import { describe, expect, test } from "vitest";
import type { DiaNoLink } from "../src/tipos.js";
import { criarCenario, marcar, servico } from "./ajuda.js";

const MANHA = { seg: { abre: "09:00", fecha: "12:00" } };

function horarios(dia: DiaNoLink): string[] {
  if (dia.situacao !== "ok") {
    throw new Error(`esperava horários, veio ${dia.situacao}`);
  }
  return dia.horarios;
}

describe("Horários disponíveis no link", () => {
  test("C08 — gera os horários livres de 30 em 30 minutos", () => {
    const { agenda } = criarCenario({ funcionamento: MANHA });
    const corte = servico(agenda, "Corte", 30);
    expect(horarios(agenda.horariosDoDia(corte, "2026-12-21"))).toEqual([
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
    ]);
  });

  test("C09 — serviço que não cabe no fim do expediente não aparece", () => {
    const { agenda } = criarCenario({
      funcionamento: { seg: { abre: "09:00", fecha: "10:00" } },
    });
    const longo = servico(agenda, "Luzes", 45);
    expect(horarios(agenda.horariosDoDia(longo, "2026-12-21"))).toEqual([
      "09:00",
    ]);
  });

  test("C10 — horário ocupado some e os vizinhos continuam", async () => {
    const { agenda } = criarCenario({ funcionamento: MANHA });
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-21", "10:00");
    const livres = horarios(agenda.horariosDoDia(corte, "2026-12-21"));
    expect(livres).not.toContain("10:00");
    expect(livres).toContain("09:30");
    expect(livres).toContain("10:30");
  });

  test("C11 — serviço longo não sobrepõe agendamento existente", async () => {
    const { agenda } = criarCenario({ funcionamento: MANHA });
    const corte = servico(agenda, "Corte", 30);
    const completo = servico(agenda, "Corte e barba", 60);
    await marcar(agenda, corte, "2026-12-21", "10:00");
    const livres = horarios(agenda.horariosDoDia(completo, "2026-12-21"));
    expect(livres).toEqual(["09:00", "10:30", "11:00"]);
  });

  test("C12 — não oferece horário no passado nem com menos de 30 min", () => {
    const { agenda } = criarCenario({
      agora: "2026-12-21T10:10",
      funcionamento: MANHA,
    });
    const corte = servico(agenda, "Corte", 30);
    expect(horarios(agenda.horariosDoDia(corte, "2026-12-21"))).toEqual([
      "11:00",
      "11:30",
    ]);
  });

  test("C12 — dia que já passou fica indisponível", () => {
    const { agenda } = criarCenario({ agora: "2026-12-22T08:00" });
    const corte = servico(agenda, "Corte", 30);
    expect(agenda.horariosDoDia(corte, "2026-12-21").situacao).toBe(
      "fora-do-limite",
    );
  });

  test("C13 — 30 dias à frente pode, 31 não", () => {
    // Agora: sábado 19/12/2026. +30 dias = 18/01/2027 (segunda). +31 = 19/01 (terça).
    const { agenda } = criarCenario();
    const corte = servico(agenda, "Corte", 30);
    expect(agenda.horariosDoDia(corte, "2027-01-18").situacao).toBe("ok");
    expect(agenda.horariosDoDia(corte, "2027-01-19")).toEqual({
      situacao: "fora-do-limite",
      aviso: "Data indisponível para agendamento",
    });
  });

  test("C14 — virada de mês e de ano", () => {
    const { agenda } = criarCenario({ agora: "2026-12-31T19:00" });
    const corte = servico(agenda, "Corte", 30);
    // 01/01/2027 é sexta-feira: 09:00 a 18:00.
    const livres = horarios(agenda.horariosDoDia(corte, "2027-01-01"));
    expect(livres[0]).toBe("09:00");
    expect(livres.at(-1)).toBe("17:30");
    expect(livres).toHaveLength(18);
  });

  test("C15 — dia lotado mostra aviso", async () => {
    const { agenda } = criarCenario({
      funcionamento: { sab: { abre: "09:00", fecha: "10:00" } },
    });
    const corte = servico(agenda, "Corte", 30);
    await marcar(agenda, corte, "2026-12-26", "09:00", "11911111111");
    await marcar(agenda, corte, "2026-12-26", "09:30", "11922222222");
    expect(agenda.horariosDoDia(corte, "2026-12-26")).toEqual({
      situacao: "lotado",
      aviso: "Sem horários livres neste dia",
    });
  });

  test("C38 — continua correto com 1.000 agendamentos no mês", async () => {
    const { agenda } = criarCenario({
      agora: "2026-12-31T19:00",
      funcionamento: {
        seg: { abre: "00:00", fecha: "23:30" },
        ter: { abre: "00:00", fecha: "23:30" },
        qua: { abre: "00:00", fecha: "23:30" },
        qui: { abre: "00:00", fecha: "23:30" },
        sex: { abre: "00:00", fecha: "23:30" },
        sab: { abre: "00:00", fecha: "23:30" },
        dom: { abre: "00:00", fecha: "23:30" },
      },
    });
    const corte = servico(agenda, "Corte", 30);
    let criados = 0;
    for (let dia = 1; dia <= 22 && criados < 1000; dia++) {
      const data = `2027-01-${String(dia).padStart(2, "0")}`;
      for (let meiaHora = 0; meiaHora < 47 && criados < 1000; meiaHora++) {
        if (dia === 15 && meiaHora === 20) {
          continue; // deixa 10:00 do dia 15 livre
        }
        const hora = `${String(Math.floor(meiaHora / 2)).padStart(2, "0")}:${meiaHora % 2 === 0 ? "00" : "30"}`;
        const numero = `119${String(10000000 + criados).padStart(8, "0")}`;
        await marcar(agenda, corte, data, hora, numero);
        criados++;
      }
    }
    expect(criados).toBe(1000);
    expect(horarios(agenda.horariosDoDia(corte, "2027-01-15"))).toEqual([
      "10:00",
    ]);
    expect(horarios(agenda.horariosDoDia(corte, "2027-01-23"))).toHaveLength(
      47,
    );
  });
});

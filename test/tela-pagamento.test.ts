import { describe, expect, test } from "vitest";
import {
  abrirTela,
  botao,
  botoes,
  campo,
  digitar,
  esperar,
  irAteDados,
  texto,
  type Tela,
} from "./tela.js";

async function irAtePix(tela: Tela): Promise<void> {
  await irAteDados(tela);
  digitar(campo(tela.raiz, "Seu nome"), "João");
  digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
  botao(tela.raiz, "Ir para o pagamento").click();
  await esperar(
    () => texto(tela.raiz).includes("Pague com Pix"),
    "tela do Pix",
  );
}

describe("Telas de pagamento", () => {
  test("C63 — preço nos cartões e no resumo; botão leva ao pagamento", async () => {
    const tela = abrirTela({ servicos: [["Corte", 30, 45]] });
    await esperar(() => texto(tela.raiz).includes("Corte"), "serviços");
    expect(texto(tela.raiz)).toContain("Corte · 30 min · R$ 45,00");
    await irAteDados(tela);
    expect(texto(tela.raiz)).toContain("R$ 45,00");
    expect(botao(tela.raiz, "Ir para o pagamento")).toBeDefined();
  });

  test("C64 — mostra QR Code, copia e cola, valor e tempo restante", async () => {
    const tela = abrirTela({ servicos: [["Corte", 30, 45]] });
    await irAtePix(tela);
    const img = tela.raiz.querySelector("img");
    expect(img?.getAttribute("src")).toBe("data:image/png;base64,iVBORw0KGgo=");
    expect(img?.getAttribute("alt")).toContain("QR Code");
    expect(texto(tela.raiz)).toContain("00020126PIXFALSO1");
    expect(botao(tela.raiz, "Copiar código")).toBeDefined();
    expect(texto(tela.raiz)).toContain("R$ 45,00");
    expect(texto(tela.raiz)).toMatch(/1[45]:\d\d/);
  });

  test("C69 — quando o Pix cai, a tela confirma sozinha", async () => {
    const tela = abrirTela({ servicos: [["Corte", 30, 45]] });
    await irAtePix(tela);
    await tela.agenda.registrarPagamento({
      eventoId: "e1",
      cobrancaId: "pay_1",
      valorCentavos: 4500,
    });
    await esperar(
      () => texto(tela.raiz).includes("Pagamento recebido! Horário confirmado"),
      "confirmação",
    );
  });

  test("C66 — prazo acabou: avisa e deixa escolher outro horário", async () => {
    const tela = abrirTela({ servicos: [["Corte", 30, 45]] });
    await irAtePix(tela);
    tela.relogio.irPara("2026-12-19T08:16");
    await esperar(
      () => texto(tela.raiz).includes("O prazo para pagar acabou"),
      "expirou",
    );
    botao(tela.raiz, "Escolher outro horário").click();
    await esperar(
      () => botoes(tela.raiz).some((b) => b.dataset.hora === "10:00"),
      "horários",
    );
  });

  test("C70 — Pix fora do ar: avisa e mantém os dados", async () => {
    const tela = abrirTela({ servicos: [["Corte", 30, 45]] });
    tela.cobrador.foraDoAr = true;
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "João");
    digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
    botao(tela.raiz, "Ir para o pagamento").click();
    await esperar(
      () =>
        texto(tela.raiz).includes(
          "Não foi possível gerar o Pix. Tente de novo.",
        ),
      "erro",
    );
    expect(campo(tela.raiz, "Seu nome").value).toBe("João");
  });

  test("C78 — modo de teste: botão 'Simular pagamento' confirma", async () => {
    const tela = abrirTela({ servicos: [["Corte", 30, 45]], modoTeste: true });
    await irAtePix(tela);
    botao(tela.raiz, "Simular pagamento").click();
    await esperar(
      () => texto(tela.raiz).includes("Pagamento recebido! Horário confirmado"),
      "confirmação",
    );
  });

  test("C78 — fora do modo de teste não há botão nem endereço de simular", async () => {
    const tela = abrirTela({ servicos: [["Corte", 30, 45]] });
    await irAtePix(tela);
    expect(
      botoes(tela.raiz).some((b) => b.textContent.includes("Simular")),
    ).toBe(false);
  });
});

import { describe, expect, test } from "vitest";
import {
  abrirTela,
  botao,
  botoes,
  campo,
  clicarQuandoAparecer,
  diaBotao,
  digitar,
  esperar,
  irAteDados,
  texto,
} from "./tela.js";

const SEM_CONEXAO = "Não foi possível conectar. Tente de novo.";

describe("Telas do cliente — casos da segunda revisão", () => {
  test("C57 — resposta atrasada de outro dia não aparece", async () => {
    const tela = abrirTela({
      atraso: (url) => (url.includes("data=2026-12-21") ? 80 : 0),
    });
    tela.agenda.definirFuncionamento({
      seg: { abre: "09:00", fecha: "10:00" },
      ter: { abre: "14:00", fecha: "15:00" },
    });
    await clicarQuandoAparecer(tela.raiz, "Corte");
    await esperar(
      () => tela.raiz.querySelector('button[data-data="2026-12-22"]') !== null,
      "dias",
    );
    diaBotao(tela.raiz, "2026-12-21").click();
    diaBotao(tela.raiz, "2026-12-22").click();
    await esperar(
      () => texto(tela.raiz).includes("14:00"),
      "horários de terça",
    );
    await new Promise((r) => setTimeout(r, 150));
    const horas = botoes(tela.raiz)
      .map((b) => b.dataset.hora)
      .filter((h) => h !== undefined);
    expect(horas).toEqual(["14:00", "14:30"]);
    expect(diaBotao(tela.raiz, "2026-12-22").getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  test("C58 — 'Tentar de novo' tocado duas vezes envia uma vez só", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "João");
    digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
    tela.semConexao.ativo = true;
    botao(tela.raiz, "Confirmar agendamento").click();
    await esperar(() => texto(tela.raiz).includes(SEM_CONEXAO), "aviso");
    tela.semConexao.ativo = false;
    const tentar = botao(tela.raiz, "Tentar de novo");
    tentar.click();
    tentar.click();
    await esperar(
      () =>
        texto(tela.raiz).includes("Você vai receber a confirmação no WhatsApp"),
      "sucesso",
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(texto(tela.raiz)).toContain(
      "Você vai receber a confirmação no WhatsApp",
    );
    expect(tela.agenda.agendaDoDia("2026-12-21").ativos).toHaveLength(1);
    expect(tela.carteiro.enviadas).toHaveLength(1);
  });

  test("C58 — durante o reenvio, o botão de confirmar fica travado", async () => {
    const tela = abrirTela({
      atraso: (url) => (url.includes("agendamentos") ? 50 : 0),
    });
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "João");
    digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
    tela.semConexao.ativo = true;
    botao(tela.raiz, "Confirmar agendamento").click();
    await esperar(() => texto(tela.raiz).includes(SEM_CONEXAO), "aviso");
    tela.semConexao.ativo = false;
    botao(tela.raiz, "Tentar de novo").click();
    expect(botao(tela.raiz, "Agendando").disabled).toBe(true);
    expect(
      botoes(tela.raiz).some((b) => b.textContent.includes("Tentar de novo")),
    ).toBe(false);
  });

  test("C59 — voltar do navegador volta um passo", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "João");
    tela.janela.history.back();
    await esperar(
      () => botoes(tela.raiz).some((b) => b.dataset.hora === "10:00"),
      "horários",
    );
    tela.janela.history.back();
    await esperar(
      () => texto(tela.raiz).includes("Corte · 30 min"),
      "serviços",
    );
  });

  test("C60 — depois de escolher um dia, o foco fica no dia", async () => {
    const tela = abrirTela();
    await clicarQuandoAparecer(tela.raiz, "Corte");
    await esperar(
      () => tela.raiz.querySelector('button[data-data="2026-12-21"]') !== null,
      "dias",
    );
    const dia = diaBotao(tela.raiz, "2026-12-21");
    dia.focus();
    dia.click();
    await esperar(() => texto(tela.raiz).includes("17:30"), "horários");
    const ativo = tela.janela.document
      .activeElement as unknown as HTMLElement | null;
    expect(ativo?.dataset.data).toBe("2026-12-21");
  });

  test("C60 — ao mudar de passo, o foco vai para o título", async () => {
    const tela = abrirTela();
    await esperar(
      () => texto(tela.raiz).includes("Corte · 30 min"),
      "serviços",
    );
    const corte = botao(tela.raiz, "Corte");
    corte.focus();
    corte.click();
    await esperar(() => texto(tela.raiz).includes("Quando?"), "passo novo");
    const ativo = tela.janela.document
      .activeElement as unknown as HTMLElement | null;
    expect(ativo?.tagName).toBe("H2");
  });

  test("C61 — erro do servidor nos serviços mostra aviso e deixa tentar de novo", async () => {
    let falhar = true;
    const tela = abrirTela({
      falhar: (url) => (falhar && url.includes("servicos") ? 503 : null),
    });
    await esperar(() => texto(tela.raiz).includes("Servidor ocupado"), "erro");
    expect(texto(tela.raiz)).not.toContain("Nenhum serviço disponível");
    falhar = false;
    botao(tela.raiz, "Tentar de novo").click();
    await esperar(
      () => texto(tela.raiz).includes("Corte · 30 min"),
      "serviços",
    );
  });

  test("C61 — erro do servidor nos horários mostra aviso", async () => {
    const tela = abrirTela({
      falhar: (url) => (url.includes("horarios") ? 503 : null),
    });
    await clicarQuandoAparecer(tela.raiz, "Corte");
    await esperar(
      () => tela.raiz.querySelector('button[data-data="2026-12-21"]') !== null,
      "dias",
    );
    diaBotao(tela.raiz, "2026-12-21").click();
    await esperar(() => texto(tela.raiz).includes("Servidor ocupado"), "erro");
    expect(botao(tela.raiz, "Tentar de novo")).toBeDefined();
  });

  test("C50 — no passo de dados, o erro aparece junto do botão de confirmar", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "veja www.golpe.com");
    digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
    botao(tela.raiz, "Confirmar agendamento").click();
    await esperar(
      () => texto(tela.raiz).includes("O nome não pode ter links"),
      "erro",
    );
    const erro = tela.raiz.querySelector('[aria-live="polite"]');
    expect(erro?.nextElementSibling?.textContent).toContain(
      "Confirmar agendamento",
    );
  });
});

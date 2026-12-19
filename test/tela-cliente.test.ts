import { describe, expect, test } from "vitest";
import { criarApp } from "../src/http.js";
import { codigoDoLink, criarCenario, marcar, servico } from "./ajuda.js";
import {
  CONFIG_HTTP,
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

describe("Telas do cliente", () => {
  test("C45 — mostra o negócio e os serviços como cartões", async () => {
    const { raiz } = abrirTela({
      servicos: [
        ["Corte", 30],
        ["Barba", 20],
      ],
    });
    await esperar(() => texto(raiz).includes("Barba"), "serviços");
    expect(raiz.querySelector("h1")?.textContent).toContain("Barbearia do Zé");
    expect(texto(raiz)).toContain("Corte · 30 min");
    expect(texto(raiz)).toContain("Barba · 20 min");
  });

  test("C45 — sem serviços, avisa", async () => {
    const { raiz } = abrirTela({ servicos: [] });
    await esperar(
      () => texto(raiz).includes("Nenhum serviço disponível no momento"),
      "aviso",
    );
  });

  test("C46 — faixa com 31 dias; fechados e bloqueados apagados", async () => {
    const tela = abrirTela();
    tela.agenda.bloquearDia("2026-12-23");
    await clicarQuandoAparecer(tela.raiz, "Corte");
    await esperar(
      () => tela.raiz.querySelectorAll("button[data-data]").length > 0,
      "dias",
    );
    const dias = Array.from(
      tela.raiz.querySelectorAll<HTMLButtonElement>("button[data-data]"),
    );
    expect(dias).toHaveLength(31);
    expect(dias[0]?.dataset.data).toBe("2026-12-19");
    expect(dias.at(-1)?.dataset.data).toBe("2027-01-18");
    expect(diaBotao(tela.raiz, "2026-12-20").disabled).toBe(true); // domingo
    expect(diaBotao(tela.raiz, "2026-12-23").disabled).toBe(true); // bloqueado
    expect(diaBotao(tela.raiz, "2026-12-21").disabled).toBe(false);
    expect(diaBotao(tela.raiz, "2026-12-21").textContent).toContain("21");
    expect(
      diaBotao(tela.raiz, "2026-12-21").textContent.toLowerCase(),
    ).toContain("seg");
  });

  test("C46 — dia lotado também fica apagado", async () => {
    const tela = abrirTela();
    tela.agenda.definirFuncionamento({
      seg: { abre: "09:00", fecha: "09:30" },
      ter: { abre: "09:00", fecha: "18:00" },
    });
    await marcar(tela.agenda, tela.corte, "2026-12-21", "09:00");
    await clicarQuandoAparecer(tela.raiz, "Corte");
    await esperar(
      () => tela.raiz.querySelector('button[data-data="2026-12-21"]') !== null,
      "dias",
    );
    expect(diaBotao(tela.raiz, "2026-12-21").disabled).toBe(true);
    expect(diaBotao(tela.raiz, "2026-12-22").disabled).toBe(false);
  });

  test("C47 — horários em botões; o escolhido fica destacado", async () => {
    const tela = abrirTela();
    await clicarQuandoAparecer(tela.raiz, "Corte");
    await esperar(
      () => tela.raiz.querySelector('button[data-data="2026-12-21"]') !== null,
      "dias",
    );
    diaBotao(tela.raiz, "2026-12-21").click();
    await esperar(() => texto(tela.raiz).includes("17:30"), "horários");
    const horas = botoes(tela.raiz).filter((b) => b.dataset.hora !== undefined);
    expect(horas.map((b) => b.dataset.hora)).toHaveLength(18);
    expect(diaBotao(tela.raiz, "2026-12-21").getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  test("C48 — máscara no WhatsApp, botão só ativa com tudo preenchido, resumo visível", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    const confirmar = botao(tela.raiz, "Confirmar agendamento");
    expect(confirmar.disabled).toBe(true);
    expect(texto(tela.raiz)).toContain("Corte");
    expect(texto(tela.raiz)).toContain("21/12");
    expect(texto(tela.raiz)).toContain("10:00");

    const nome = campo(tela.raiz, "Seu nome");
    const whats = campo(tela.raiz, "WhatsApp");
    digitar(whats, "11912345678");
    expect(whats.value).toBe("(11) 91234-5678");
    expect(botao(tela.raiz, "Confirmar agendamento").disabled).toBe(true);
    digitar(nome, "João");
    expect(botao(tela.raiz, "Confirmar agendamento").disabled).toBe(false);
    digitar(whats, "1191234");
    expect(whats.value).toBe("(11) 9123-4");
    expect(botao(tela.raiz, "Confirmar agendamento").disabled).toBe(true);
    digitar(whats, "2133334444");
    expect(whats.value).toBe("(21) 3333-4444");
    expect(botao(tela.raiz, "Confirmar agendamento").disabled).toBe(false);
  });

  test("C49 — confirma, não duplica com clique duplo e mostra o sucesso", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "João");
    digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
    const confirmar = botao(tela.raiz, "Confirmar agendamento");
    confirmar.click();
    confirmar.click();
    expect(confirmar.disabled).toBe(true);
    await esperar(
      () =>
        texto(tela.raiz).includes("Você vai receber a confirmação no WhatsApp"),
      "sucesso",
    );
    expect(tela.agenda.agendaDoDia("2026-12-21").ativos).toHaveLength(1);
    expect(tela.carteiro.enviadas).toHaveLength(1);
    const link = tela.raiz.querySelector<HTMLAnchorElement>(
      'a[href*="/cancelar/"]',
    );
    expect(link?.getAttribute("href")).toMatch(
      /\/cancelar\/[A-Za-z0-9_-]{20,}$/,
    );
    expect(texto(tela.raiz)).toContain("10:00");
  });

  test("C50 — horário ocupado: avisa, atualiza horários e mantém os dados", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "João");
    digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
    await marcar(
      tela.agenda,
      tela.corte,
      "2026-12-21",
      "10:00",
      "11955555555",
      "Outro",
    );
    botao(tela.raiz, "Confirmar agendamento").click();
    await esperar(
      () =>
        texto(tela.raiz).includes(
          "Esse horário acabou de ser ocupado, escolha outro",
        ),
      "erro de ocupado",
    );
    await esperar(
      () => texto(tela.raiz).includes("10:30"),
      "horários atualizados",
    );
    expect(botoes(tela.raiz).some((b) => b.dataset.hora === "10:00")).toBe(
      false,
    );
    botoes(tela.raiz)
      .find((b) => b.dataset.hora === "10:30")
      ?.click();
    await esperar(() => texto(tela.raiz).includes("Seu nome"), "formulário");
    expect(campo(tela.raiz, "Seu nome").value).toBe("João");
    expect(campo(tela.raiz, "WhatsApp").value).toBe("(11) 91234-5678");
  });

  test("C50 — nome com link: erro em destaque e dados continuam", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "veja www.golpe.com");
    digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
    botao(tela.raiz, "Confirmar agendamento").click();
    await esperar(
      () =>
        texto(tela.raiz).includes(
          "O nome não pode ter links nem quebras de linha",
        ),
      "erro",
    );
    expect(campo(tela.raiz, "Seu nome").value).toBe("veja www.golpe.com");
    expect(botao(tela.raiz, "Confirmar agendamento").disabled).toBe(false);
  });

  test("C51 — página de cancelamento com o mesmo visual", async () => {
    const cenario = criarCenario();
    const corte = servico(cenario.agenda, "Corte", 30);
    const r = await cenario.agenda.agendar({
      servicoId: corte,
      data: "2026-12-22",
      hora: "15:00",
      nome: "João",
      whatsapp: "11912345678",
    });
    if (!r.ok) {
      expect.fail(r.erro);
    }
    const app = criarApp(cenario.agenda, CONFIG_HTTP);
    const caminho = `/cancelar/${codigoDoLink(r.valor.linkCancelar)}`;
    const inicial = await (await app.request("/")).text();
    const pagina = await (await app.request(caminho)).text();
    const estilo = (html: string) => /<style>[\s\S]*<\/style>/.exec(html)?.[0];
    expect(estilo(pagina)).toBeDefined();
    expect(estilo(pagina)).toBe(estilo(inicial));
    expect(pagina).toContain('class="cartao"');
    expect(pagina).toContain("Barbearia do Zé");
    expect(pagina).toContain("Confirmar cancelamento");
    const depois = await (
      await app.request(caminho, { method: "POST" })
    ).text();
    expect(depois).toContain("Seu horário foi cancelado");
    expect(depois).toContain('href="/"');
    expect(estilo(depois)).toBe(estilo(inicial));
    const deNovo = await (await app.request(caminho)).text();
    expect(deNovo).toContain("Este horário já foi cancelado");
    expect(estilo(deNovo)).toBe(estilo(inicial));
    const invalido = await (await app.request("/cancelar/inventado")).text();
    expect(invalido).toContain("Link inválido");
    expect(estilo(invalido)).toBe(estilo(inicial));
  });

  test("C51 — menos de 2h: aviso no mesmo visual", async () => {
    const cenario = criarCenario();
    const corte = servico(cenario.agenda, "Corte", 30);
    const r = await cenario.agenda.agendar({
      servicoId: corte,
      data: "2026-12-19",
      hora: "09:30",
      nome: "João",
      whatsapp: "11912345678",
    });
    if (!r.ok) {
      expect.fail(r.erro);
    }
    const app = criarApp(cenario.agenda, CONFIG_HTTP);
    const html = await (
      await app.request(`/cancelar/${codigoDoLink(r.valor.linkCancelar)}`, {
        method: "POST",
      })
    ).text();
    expect(html).toContain("fale direto com o estabelecimento");
    expect(html).toContain('class="cartao"');
  });

  test("C53 — campos com rótulo, erros anunciados, dias como botões", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    expect(campo(tela.raiz, "Seu nome").getAttribute("autocomplete")).toBe(
      "name",
    );
    expect(campo(tela.raiz, "WhatsApp").getAttribute("inputmode")).toBe("tel");
    expect(tela.raiz.querySelector('[aria-live="polite"]')).not.toBeNull();
    expect(tela.raiz.querySelector("[onclick]")).toBeNull();
  });

  test("C54 — sem conexão: avisa, deixa tentar de novo e não perde nada", async () => {
    const tela = abrirTela();
    tela.semConexao.ativo = true;
    // A primeira busca (serviços) falha.
    await esperar(
      () =>
        texto(tela.raiz).includes("Não foi possível conectar. Tente de novo."),
      "aviso de conexão",
    );
    tela.semConexao.ativo = false;
    botao(tela.raiz, "Tentar de novo").click();
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "João");
    digitar(campo(tela.raiz, "WhatsApp"), "11912345678");
    tela.semConexao.ativo = true;
    botao(tela.raiz, "Confirmar agendamento").click();
    await esperar(
      () =>
        texto(tela.raiz).includes("Não foi possível conectar. Tente de novo."),
      "aviso de conexão ao confirmar",
    );
    expect(campo(tela.raiz, "Seu nome").value).toBe("João");
    tela.semConexao.ativo = false;
    botao(tela.raiz, "Tentar de novo").click();
    await esperar(
      () =>
        texto(tela.raiz).includes("Você vai receber a confirmação no WhatsApp"),
      "sucesso",
    );
  });

  test("C55 — nomes com HTML aparecem como texto", async () => {
    const { raiz } = abrirTela({ servicos: [["<b>Corte</b><img src=x>", 30]] });
    await esperar(() => texto(raiz).includes("<b>Corte</b>"), "serviço");
    expect(raiz.querySelector("b")).toBeNull();
    expect(raiz.querySelector("img")).toBeNull();
  });

  test("C55 — nome do negócio com HTML é escapado na página", async () => {
    const cenario = criarCenario({
      nomeNegocio: "Zé <script>alert(1)</script>",
    });
    const app = criarApp(cenario.agenda, CONFIG_HTTP);
    const html = await (await app.request("/")).text();
    expect(html).toContain('<main id="app">');
    expect(html).toContain("Zé &lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)");
  });

  test("C56 — Voltar mantém as escolhas", async () => {
    const tela = abrirTela();
    await irAteDados(tela);
    digitar(campo(tela.raiz, "Seu nome"), "João");
    botao(tela.raiz, "Voltar").click();
    await esperar(
      () => botoes(tela.raiz).some((b) => b.dataset.hora === "10:00"),
      "horários",
    );
    expect(
      botoes(tela.raiz)
        .find((b) => b.dataset.hora === "10:00")
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(diaBotao(tela.raiz, "2026-12-21").getAttribute("aria-pressed")).toBe(
      "true",
    );
    botoes(tela.raiz)
      .find((b) => b.dataset.hora === "10:00")
      ?.click();
    await esperar(() => texto(tela.raiz).includes("Seu nome"), "formulário");
    expect(campo(tela.raiz, "Seu nome").value).toBe("João");
    botao(tela.raiz, "Voltar").click();
    await esperar(
      () => botoes(tela.raiz).some((b) => b.dataset.hora === "10:00"),
      "horários",
    );
    botao(tela.raiz, "Voltar").click();
    await esperar(
      () => texto(tela.raiz).includes("Corte · 30 min"),
      "serviços",
    );
  });
});

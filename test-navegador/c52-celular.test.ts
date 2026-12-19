import { serve, type ServerType } from "@hono/node-server";
import { launch, type Browser, type Page } from "puppeteer-core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { criarApp } from "../src/http.js";
import { criarCenario, servico } from "../test/ajuda.js";
import { CONFIG_HTTP } from "../test/tela.js";

/**
 * Abre a página num Chrome de verdade, com tela de celular, e confere o
 * layout. Precisa do Google Chrome instalado (caminho em CHROME, se não for o
 * padrão do Linux).
 */
const CHROME = process.env.CHROME ?? "/usr/bin/google-chrome";

let navegador: Browser;
let servidor: ServerType;
let endereco = "";

beforeAll(async () => {
  const { agenda } = criarCenario();
  servico(agenda, "Corte", 30);
  servico(agenda, "Corte e barba com toalha quente e acabamento", 60);
  const app = criarApp(agenda, CONFIG_HTTP);
  await new Promise<void>((pronto) => {
    servidor = serve({ fetch: app.fetch, port: 0 }, (info) => {
      endereco = `http://localhost:${String(info.port)}`;
      pronto();
    });
  });
  navegador = await launch({
    executablePath: CHROME,
    args: ["--no-sandbox"],
  });
});

afterAll(async () => {
  await navegador.close();
  servidor.close();
});

async function semRolagemLateral(pagina: Page): Promise<void> {
  const larguras = await pagina.evaluate(() => ({
    conteudo: document.documentElement.scrollWidth,
    tela: window.innerWidth,
  }));
  expect(larguras.conteudo).toBeLessThanOrEqual(larguras.tela);
}

async function botoesPequenos(pagina: Page): Promise<string[]> {
  return pagina.evaluate(() =>
    Array.from(document.querySelectorAll("button, a"))
      .filter((b) => b.getBoundingClientRect().height < 44)
      .map((b) => b.textContent),
  );
}

describe("C52 — celular primeiro", () => {
  test("360 px: nada corta, botões com pelo menos 44 px, em todos os passos", async () => {
    const pagina = await navegador.newPage();
    await pagina.setViewport({ width: 360, height: 740, deviceScaleFactor: 2 });
    await pagina.goto(endereco);
    await pagina.waitForSelector("button[data-servico]");
    await semRolagemLateral(pagina);
    expect(await botoesPequenos(pagina)).toEqual([]);

    await pagina.click("button[data-servico]");
    await pagina.waitForSelector('button[data-data="2026-12-21"]');
    await pagina.click('button[data-data="2026-12-21"]');
    await pagina.waitForSelector('button[data-hora="10:00"]');
    await semRolagemLateral(pagina);
    expect(await botoesPequenos(pagina)).toEqual([]);

    await pagina.click('button[data-hora="10:00"]');
    await pagina.waitForSelector("input");
    await semRolagemLateral(pagina);
    expect(await botoesPequenos(pagina)).toEqual([]);

    await pagina.type("#campo-nome", "Maria Aparecida dos Santos Oliveira");
    await pagina.type("#campo-whatsapp", "11912345678");
    await pagina.click(".principal");
    await pagina.waitForSelector("a.link");
    await semRolagemLateral(pagina);
    expect(await botoesPequenos(pagina)).toEqual([]);

    const link = await pagina.$eval(
      "a.link",
      (a) => a.getAttribute("href") ?? "",
    );
    await pagina.goto(link.replace("https://agenda.exemplo.com", endereco));
    await pagina.waitForSelector("form button");
    await semRolagemLateral(pagina);
    expect(await botoesPequenos(pagina)).toEqual([]);
    await pagina.close();
  });

  test("computador: conteúdo centralizado com largura confortável", async () => {
    const pagina = await navegador.newPage();
    await pagina.setViewport({ width: 1440, height: 900 });
    await pagina.goto(endereco);
    await pagina.waitForSelector("button[data-servico]");
    const caixa = await pagina.evaluate(() => {
      const r = document.getElementById("app")?.getBoundingClientRect();
      return r === undefined ? null : { esquerda: r.left, largura: r.width };
    });
    expect(caixa).not.toBeNull();
    if (caixa !== null) {
      expect(caixa.largura).toBeLessThanOrEqual(640);
      expect(Math.abs(caixa.esquerda * 2 + caixa.largura - 1440)).toBeLessThan(
        4,
      );
    }
    await pagina.close();
  });
});

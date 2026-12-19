import { Window } from "happy-dom";
import { iniciarApp } from "../src/cliente/app.js";
import { criarApp } from "../src/http.js";
import { criarCenario, type Cenario } from "./ajuda.js";

export const CONFIG_HTTP = {
  senhaDono: "senha-do-ze",
  segredoSessao: "x".repeat(32),
};

export interface Tela extends Cenario {
  raiz: HTMLElement;
  janela: Window;
  corte: string;
  /** Liga e desliga a "internet" entre a página e o servidor. */
  semConexao: { ativo: boolean };
}

export function abrirTela(opcoes?: {
  servicos?: ([string, number] | [string, number, number])[];
  modoTeste?: boolean;
  /** Atraso (ms) para responder cada endereço, para simular servidor lento. */
  atraso?: (url: string) => number;
  /** Status falso para certos endereços (ex.: 503). */
  falhar?: (url: string) => number | null;
}): Tela {
  const cenario = criarCenario();
  const ids = (opcoes?.servicos ?? [["Corte", 30]]).map(
    ([nome, min, preco]) => {
      const r = cenario.agenda.cadastrarServico(nome, min, preco);
      if (!r.ok) {
        throw new Error(r.erro);
      }
      return r.valor.id;
    },
  );
  const app = criarApp(cenario.agenda, {
    ...CONFIG_HTTP,
    modoTeste: opcoes?.modoTeste ?? false,
  });
  const janela = new Window({ url: "http://localhost:3000/" });
  janela.document.body.innerHTML = '<main id="app"></main>';
  const raiz = janela.document.getElementById("app") as unknown as HTMLElement;
  const semConexao = { ativo: false };
  const buscar = (async (
    entrada: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    await Promise.resolve();
    if (semConexao.ativo) {
      throw new TypeError("Failed to fetch");
    }
    const url =
      typeof entrada === "string"
        ? entrada
        : entrada instanceof URL
          ? entrada.href
          : entrada.url;
    const espera = opcoes?.atraso?.(url) ?? 0;
    if (espera > 0) {
      await new Promise((r) => setTimeout(r, espera));
    }
    const status = opcoes?.falhar?.(url) ?? null;
    if (status !== null) {
      return new Response(JSON.stringify({ erro: "Servidor ocupado" }), {
        status,
      });
    }
    return app.request(url, init);
  }) as typeof fetch;
  iniciarApp(raiz, buscar, { intervaloMs: 10 });
  return { ...cenario, raiz, janela, corte: ids[0] ?? "", semConexao };
}

/** Espera até a condição ser verdadeira (as telas carregam dados do servidor). */
export async function esperar(
  condicao: () => boolean,
  descricao = "condição",
): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (condicao()) {
      return;
    }
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`Tempo esgotado esperando: ${descricao}`);
}

export function texto(raiz: HTMLElement): string {
  return raiz.textContent.replace(/\s+/g, " ");
}

export function botoes(raiz: HTMLElement): HTMLButtonElement[] {
  return Array.from(raiz.querySelectorAll("button"));
}

export function botao(raiz: HTMLElement, rotulo: string): HTMLButtonElement {
  const achado = botoes(raiz).find((b) =>
    b.textContent.replace(/\s+/g, " ").includes(rotulo),
  );
  if (achado === undefined) {
    throw new Error(`Botão não encontrado: ${rotulo}`);
  }
  return achado;
}

export async function clicarQuandoAparecer(
  raiz: HTMLElement,
  rotulo: string,
): Promise<void> {
  await esperar(
    () => botoes(raiz).some((b) => b.textContent.includes(rotulo)),
    `botão "${rotulo}"`,
  );
  botao(raiz, rotulo).click();
}

export function diaBotao(raiz: HTMLElement, data: string): HTMLButtonElement {
  const b = raiz.querySelector<HTMLButtonElement>(
    `button[data-data="${data}"]`,
  );
  if (b === null) {
    throw new Error(`Dia não encontrado: ${data}`);
  }
  return b;
}

export function digitar(campo: HTMLInputElement, valor: string): void {
  campo.value = valor;
  const janela = campo.ownerDocument.defaultView;
  if (janela === null) {
    throw new Error("campo fora de uma janela");
  }
  campo.dispatchEvent(new janela.Event("input", { bubbles: true }));
}

export function campo(raiz: HTMLElement, rotulo: string): HTMLInputElement {
  const label = Array.from(raiz.querySelectorAll("label")).find((l) =>
    l.textContent.includes(rotulo),
  );
  const id = label?.getAttribute("for");
  const input =
    id === null || id === undefined
      ? null
      : raiz.ownerDocument.getElementById(id);
  if (input === null) {
    throw new Error(`Campo não encontrado: ${rotulo}`);
  }
  return input as HTMLInputElement;
}

/** Leva a tela até o passo de dados: Corte, segunda 21/12, 10:00. */
export async function irAteDados(tela: Tela): Promise<void> {
  await clicarQuandoAparecer(tela.raiz, "Corte");
  await esperar(
    () => tela.raiz.querySelector('button[data-data="2026-12-21"]') !== null,
    "faixa de dias",
  );
  diaBotao(tela.raiz, "2026-12-21").click();
  await clicarQuandoAparecer(tela.raiz, "10:00");
  await esperar(() => texto(tela.raiz).includes("Seu nome"), "formulário");
}

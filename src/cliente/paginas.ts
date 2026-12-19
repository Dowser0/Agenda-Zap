import { readFileSync } from "node:fs";
import ts from "typescript";
import { ESTILO } from "./estilo.js";

export function escapar(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function inicial(nome: string): string {
  return Array.from(nome.trim())[0]?.toUpperCase() ?? "•";
}

function documento(titulo: string, corpo: string): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0f5b49">
<title>${escapar(titulo)}</title>
<style>${ESTILO}</style>
</head>
<body>${corpo}</body>
</html>`;
}

function marca(negocio: string, subtitulo: string): string {
  return `<header class="marca"><div class="marca-icone" aria-hidden="true">${escapar(inicial(negocio))}</div><div><h1>${escapar(negocio)}</h1><p class="subtitulo">${escapar(subtitulo)}</p></div></header>`;
}

let scriptDoApp: string | undefined;

/** O código das telas (src/cliente/app.ts) convertido para JavaScript. */
function codigoDoApp(): string {
  if (scriptDoApp === undefined) {
    const fonte = readFileSync(new URL("./app.ts", import.meta.url), "utf8");
    const js = ts.transpileModule(fonte, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.ESNext,
      },
    }).outputText;
    scriptDoApp = `${js.replace(/^export /gm, "")}
iniciarApp(document.getElementById("app"), window.fetch.bind(window));`;
  }
  return scriptDoApp;
}

export function paginaAgendamento(negocio: string): string {
  return documento(
    `Agendar — ${negocio}`,
    `<main id="app"><noscript>Ative o JavaScript para agendar.</noscript></main><script type="module">${codigoDoApp().replaceAll("</", "<\\/")}</script>`,
  );
}

export interface DadosDoHorario {
  negocio: string;
  servico: string;
  data: string;
  hora: string;
}

function resumo(h: DadosDoHorario): string {
  return `<dl class="resumo"><div><dt>Serviço</dt><dd>${escapar(h.servico)}</dd></div><div><dt>Dia</dt><dd>${escapar(h.data)}</dd></div><div><dt>Horário</dt><dd>${escapar(h.hora)}</dd></div></dl>`;
}

const LINK_NOVO = `<p><a class="botao principal" href="/">Marcar outro horário</a></p>`;

export function paginaCancelar(h: DadosDoHorario): string {
  return documento(
    "Cancelar horário",
    `<div class="pagina">${marca(h.negocio, "Cancelar horário")}<section class="cartao"><h2>Quer mesmo cancelar?</h2>${resumo(h)}</section><form method="post"><button class="perigo" type="submit">Confirmar cancelamento</button></form><p class="aviso">Só abrir este link não cancela nada.</p></div>`,
  );
}

export function paginaJaCancelado(h: DadosDoHorario): string {
  return documento(
    "Horário cancelado",
    `<div class="pagina">${marca(h.negocio, "Cancelar horário")}<section class="cartao"><h2>Este horário já foi cancelado</h2>${resumo(h)}</section>${LINK_NOVO}</div>`,
  );
}

export function paginaResultado(
  negocio: string,
  titulo: string,
  sucesso: boolean,
  subtitulo = "Cancelar horário",
  mostrarLinkNovo = true,
): string {
  const icone = sucesso
    ? `<div class="sucesso-icone" aria-hidden="true">✓</div>`
    : "";
  return documento(
    titulo,
    `<div class="pagina">${marca(negocio, subtitulo)}<section class="cartao">${icone}<h2>${escapar(titulo)}</h2></section>${mostrarLinkNovo ? LINK_NOVO : ""}</div>`,
  );
}

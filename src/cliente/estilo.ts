/** Visual compartilhado por todas as telas do cliente. */
export const ESTILO = `
:root {
  --fundo: #f5f2ec;
  --cartao: #ffffff;
  --texto: #1d1b18;
  --suave: #5f5a52;
  --linha: #e6e0d6;
  /* Bordas de botões e campos: contraste de pelo menos 3:1 com o branco. */
  --borda: #8d867a;
  --destaque: #0f5b49;
  --destaque-forte: #0a4537;
  --destaque-claro: #e3efe9;
  --erro: #a3261b;
  --raio: 18px;
  --sombra: 0 1px 2px rgba(29, 27, 24, 0.06), 0 8px 24px rgba(29, 27, 24, 0.06);
  color-scheme: light;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  min-height: 100vh;
  background: var(--fundo);
  color: var(--texto);
  font: 16px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}
#app, .pagina {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 28px 18px 48px;
}
.marca {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 24px;
}
.marca-icone {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  background: var(--destaque);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 20px;
  flex: none;
}
h1 { font-size: 1.35rem; line-height: 1.25; margin: 0; letter-spacing: -0.01em; overflow-wrap: anywhere; }
.subtitulo { margin: 2px 0 0; color: var(--suave); font-size: 0.95rem; }
h2 { font-size: 1.1rem; margin: 0 0 14px; letter-spacing: -0.01em; }
.passos { display: flex; gap: 6px; margin-bottom: 18px; }
.passo { height: 4px; flex: 1; border-radius: 4px; background: var(--linha); }
.passo.feito { background: var(--destaque); }
.cartao {
  background: var(--cartao);
  border-radius: var(--raio);
  box-shadow: var(--sombra);
  padding: 20px;
  margin-bottom: 16px;
}
button, .botao {
  font: inherit;
  min-height: 48px;
  border-radius: 14px;
  border: 1px solid var(--borda);
  background: var(--cartao);
  color: var(--texto);
  padding: 10px 16px;
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: background-color 0.15s, border-color 0.15s, transform 0.05s;
}
button:hover:not(:disabled) { border-color: var(--destaque); }
button:active:not(:disabled) { transform: scale(0.98); }
button:focus-visible, a:focus-visible, input:focus-visible {
  outline: 3px solid var(--destaque);
  outline-offset: 2px;
}
button:disabled { cursor: not-allowed; opacity: 0.45; }
.dia:disabled { border-color: var(--linha); }
.principal {
  width: 100%;
  background: var(--destaque);
  border-color: var(--destaque);
  color: #fff;
  font-weight: 600;
}
.principal:hover:not(:disabled) { background: var(--destaque-forte); }
.perigo { width: 100%; background: var(--erro); border-color: var(--erro); color: #fff; font-weight: 600; }
.voltar { border: none; background: none; color: var(--destaque); font-weight: 600; padding-left: 0; padding-right: 0; margin-bottom: 8px; }
.servicos { display: grid; gap: 12px; }
.servico {
  width: 100%;
  justify-content: space-between;
  padding: 16px 18px;
  min-height: 64px;
  text-align: left;
}
.servico-nome { font-weight: 600; overflow-wrap: anywhere; }
.separador { display: none; }
.servico-duracao { color: var(--suave); white-space: nowrap; font-size: 0.95rem; }
.dias {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  padding: 2px 2px 10px;
  margin: 0 -2px 6px;
}
.dia {
  flex: none;
  width: 60px;
  min-height: 72px;
  flex-direction: column;
  gap: 0;
  padding: 8px 4px;
  scroll-snap-align: start;
}
.dia-semana { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--suave); }
.dia-numero { font-size: 1.25rem; font-weight: 700; }
.dia-mes { font-size: 0.72rem; color: var(--suave); }
.dia[aria-pressed="true"], .hora[aria-pressed="true"] {
  background: var(--destaque);
  border-color: var(--destaque);
  color: #fff;
}
.dia[aria-pressed="true"] .dia-semana, .dia[aria-pressed="true"] .dia-mes { color: #e9f3ef; }
.horas { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; }
.hora { font-variant-numeric: tabular-nums; font-weight: 600; }
.resumo { display: grid; gap: 4px; margin: 0; }
.resumo div { display: flex; justify-content: space-between; gap: 12px; }
.resumo dt { color: var(--suave); }
.resumo dd { margin: 0; font-weight: 600; text-align: right; overflow-wrap: anywhere; }
.campo { display: grid; gap: 6px; margin-bottom: 14px; }
label { font-weight: 600; font-size: 0.95rem; }
input {
  font: inherit;
  min-height: 48px;
  width: 100%;
  border: 1px solid var(--borda);
  border-radius: 12px;
  padding: 10px 14px;
  background: #fff;
  color: var(--texto);
}
.dica { color: var(--suave); font-size: 0.85rem; margin: 0; }
.aviso { color: var(--suave); margin: 8px 0 0; }
.erro {
  background: #fbeceb;
  color: var(--erro);
  border-radius: 12px;
  padding: 12px 14px;
  margin: 0 0 14px;
  font-weight: 600;
}
.erro:empty { display: none; }
.sucesso-icone {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--destaque-claro);
  color: var(--destaque);
  display: grid;
  place-items: center;
  font-size: 28px;
  margin-bottom: 12px;
}
.link {
  color: var(--destaque);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
.tentar { margin-top: 10px; }
.servico-duracao { margin-left: auto; }
.servico-preco { color: var(--destaque); font-weight: 700; white-space: nowrap; }
.pix { display: grid; gap: 12px; justify-items: center; text-align: center; }
.pix-valor { font-size: 1.8rem; font-weight: 700; margin: 0; font-variant-numeric: tabular-nums; }
.pix-qr { width: 220px; height: 220px; image-rendering: pixelated; border: 1px solid var(--linha); border-radius: 12px; padding: 8px; background: #fff; }
.prazo { margin: 0; color: var(--suave); }
.prazo-relogio { color: var(--texto); font-variant-numeric: tabular-nums; }
.pix label { justify-self: start; }
textarea {
  font: 0.85rem/1.4 ui-monospace, Menlo, Consolas, monospace;
  width: 100%;
  border: 1px solid var(--borda);
  border-radius: 12px;
  padding: 10px 12px;
  resize: none;
  word-break: break-all;
  color: var(--texto);
  background: #faf8f4;
}
.secundario { width: 100%; margin-top: 12px; border-style: dashed; color: var(--suave); }
.carregando { color: var(--suave); }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;

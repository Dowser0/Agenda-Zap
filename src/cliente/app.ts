/**
 * Telas do cliente (roda no navegador). Este arquivo não importa nada: o
 * servidor o transforma em JavaScript e o coloca direto na página.
 *
 * Todo texto vindo do servidor entra na tela com `textContent`, nunca como
 * HTML, para que um nome como "<b>" apareça como texto.
 */

interface ServicoNaTela {
  id: string;
  nome: string;
  duracaoMinutos: number;
  /** 0 = sem cobrança. */
  precoCentavos?: number;
}

interface PixNaTela {
  copiaECola: string;
  qrCodeBase64: string;
  valorCentavos: number;
  segundosRestantes: number;
}

interface DiaNaTela {
  data: string;
  semana: string;
  disponivel: boolean;
}

interface ConfirmacaoNaTela {
  servico: string;
  data: string;
  hora: string;
  linkCancelar: string;
  codigo?: string;
  situacao?: string;
  pix?: PixNaTela;
}

type Etapa = "servico" | "quando" | "dados" | "pagamento" | "sucesso";

const SEM_CONEXAO = "Não foi possível conectar. Tente de novo.";
const MESES = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

const NOMES_DOS_DIAS: Record<string, string> = {
  seg: "seg",
  ter: "ter",
  qua: "qua",
  qui: "qui",
  sex: "sex",
  sab: "sáb",
  dom: "dom",
};

/** 4550 → "R$ 45,50" (igual a src/dinheiro.ts; este arquivo não importa nada). */
function reais(centavos: number): string {
  const inteiro = Math.floor(centavos / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const resto = (centavos % 100).toString().padStart(2, "0");
  return `R$ ${inteiro},${resto}`;
}

function temPreco(s: ServicoNaTela | null): boolean {
  return (s?.precoCentavos ?? 0) > 0;
}

/** 900 → "15:00" */
function relogioDe(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const min = Math.floor(s / 60)
    .toString()
    .padStart(2, "0");
  return `${min}:${(s % 60).toString().padStart(2, "0")}`;
}

/** Espera sem segurar o Node aberto (nos testes) e sem nada no navegador. */
function depois(ms: number, acao: () => void): void {
  const t: unknown = setTimeout(acao, ms);
  if (typeof t === "object" && t !== null && "unref" in t) {
    (t as { unref: () => void }).unref();
  }
}

function nomeDoDia(semana: string): string {
  return NOMES_DOS_DIAS[semana] ?? semana;
}

/** "11912345678" → "(11) 91234-5678", formatando enquanto a pessoa digita. */
export function mascararWhatsApp(digitado: string): string {
  let d = digitado.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) {
    d = d.slice(2);
  }
  d = d.slice(0, 11);
  if (d.length === 0) {
    return "";
  }
  if (d.length <= 2) {
    return `(${d}`;
  }
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  const corte = d.length === 11 ? 5 : 4;
  const numero =
    resto.length > corte
      ? `${resto.slice(0, corte)}-${resto.slice(corte)}`
      : resto;
  return `(${ddd}) ${numero}`;
}

function digitos(texto: string): string {
  return mascararWhatsApp(texto).replace(/\D/g, "");
}

function dataCurta(data: string, semana?: string): string {
  const [, mes = "", dia = ""] = data.split("-");
  const prefixo = semana === undefined ? "" : `${nomeDoDia(semana)}, `;
  return `${prefixo}${dia}/${mes}`;
}

class ErroDeConexao extends Error {}

/** O servidor respondeu, mas com erro (ex.: sobrecarregado). */
class ErroDoServidor extends Error {}

export function iniciarApp(
  raiz: HTMLElement,
  buscar: typeof fetch,
  opcoes?: { intervaloMs?: number },
): void {
  const doc = raiz.ownerDocument;
  const intervaloMs = opcoes?.intervaloMs ?? 3000;

  const estado = {
    negocio: "",
    etapa: "servico" as Etapa,
    servicos: null as ServicoNaTela[] | null,
    servico: null as ServicoNaTela | null,
    dias: null as DiaNaTela[] | null,
    data: null as string | null,
    horarios: null as string[] | null,
    avisoDoDia: "",
    hora: null as string | null,
    nome: "",
    whatsapp: "",
    erro: "",
    /** Quando a conexão falha, o que o botão "Tentar de novo" refaz. */
    tentarDeNovo: null as (() => void) | null,
    enviando: false,
    confirmacao: null as ConfirmacaoNaTela | null,
    modoTeste: false,
    /** Pagamento: Pix em aberto, prazo e se o prazo acabou. */
    pix: null as PixNaTela | null,
    prazo: 0,
    prazoAcabou: false,
    pago: false,
    /** Muda a cada reserva, para parar a consulta de uma reserva antiga. */
    rodada: 0,
  };

  /**
   * A área de erro é sempre o mesmo elemento, para o leitor de tela anunciar
   * cada erro uma vez.
   */
  const areaErro = doc.createElement("div");
  areaErro.className = "erro";
  areaErro.setAttribute("aria-live", "polite");

  function travarEnvio(): void {
    estado.enviando = true;
  }

  // ---------- Histórico (botão voltar do celular) ----------

  const janela = doc.defaultView;
  let passosNoHistorico = 0;

  function avancarNoHistorico(): void {
    if (janela !== null) {
      janela.history.pushState({ agendaZap: true }, "");
      passosNoHistorico++;
    }
  }

  function aoTocarVoltar(): void {
    if (janela !== null && passosNoHistorico > 0) {
      janela.history.back(); // o "popstate" abaixo faz o resto
    } else {
      voltar();
    }
  }

  janela?.addEventListener("popstate", () => {
    if (passosNoHistorico === 0) {
      return;
    }
    passosNoHistorico--;
    if (estado.etapa === "sucesso") {
      recomecar();
    } else {
      voltar();
    }
  });

  // ---------- Conversa com o servidor ----------

  async function pedir(
    caminho: string,
    init?: RequestInit,
  ): Promise<{ status: number; corpo: unknown }> {
    let resposta: Response;
    try {
      resposta = await buscar(caminho, init);
    } catch {
      throw new ErroDeConexao();
    }
    let corpo: unknown;
    try {
      corpo = await resposta.json();
    } catch {
      corpo = null;
    }
    return { status: resposta.status, corpo };
  }

  /** Para buscas de dados: qualquer resposta de erro vira aviso na tela. */
  function exigirOk(r: { status: number; corpo: unknown }): unknown {
    if (r.status >= 400) {
      throw new ErroDoServidor(mensagemDeErro(r.corpo));
    }
    return r.corpo;
  }

  function mensagemDeErro(corpo: unknown): string {
    if (typeof corpo === "object" && corpo !== null && "erro" in corpo) {
      const erro = corpo.erro;
      if (typeof erro === "string") {
        return erro;
      }
    }
    return "Algo deu errado. Tente de novo.";
  }

  /**
   * Roda uma ação; se a conexão cair ou o servidor der erro, mostra o aviso e
   * guarda a ação para o botão "Tentar de novo". `antes` prepara a tela a cada
   * nova tentativa (ex.: travar o botão de confirmar).
   */
  function comConexao(acao: () => Promise<void>, antes?: () => void): void {
    estado.tentarDeNovo = null;
    acao().catch((erro: unknown) => {
      estado.enviando = false;
      estado.erro =
        erro instanceof ErroDeConexao
          ? SEM_CONEXAO
          : erro instanceof ErroDoServidor
            ? erro.message
            : "Algo deu errado. Tente de novo.";
      let usado = false;
      estado.tentarDeNovo = () => {
        if (usado) {
          return;
        }
        usado = true;
        estado.tentarDeNovo = null;
        estado.erro = "";
        antes?.();
        desenhar();
        comConexao(acao, antes);
      };
      desenhar();
    });
  }

  async function carregarInicio(): Promise<void> {
    const [negocio, servicos] = await Promise.all([
      pedir("/api/publico/negocio"),
      pedir("/api/publico/servicos"),
    ]);
    const info = exigirOk(negocio) as {
      nome?: unknown;
      modoTeste?: unknown;
    } | null;
    const lista = exigirOk(servicos);
    estado.negocio = typeof info?.nome === "string" ? info.nome : "";
    estado.modoTeste = info?.modoTeste === true;
    estado.servicos = Array.isArray(lista) ? (lista as ServicoNaTela[]) : [];
    desenhar();
  }

  async function carregarDias(): Promise<void> {
    const servico = estado.servico;
    if (servico === null) {
      return;
    }
    const r = await pedir(
      `/api/publico/dias?servico=${encodeURIComponent(servico.id)}`,
    );
    const corpo = exigirOk(r);
    if (estado.servico?.id !== servico.id) {
      return; // a pessoa trocou de serviço enquanto esperava: resposta velha
    }
    estado.dias = Array.isArray(corpo) ? (corpo as DiaNaTela[]) : [];
    if (
      estado.data !== null &&
      !estado.dias.some((d) => d.data === estado.data && d.disponivel)
    ) {
      estado.data = null;
      estado.horarios = null;
    }
    desenhar();
    if (estado.data !== null) {
      await carregarHorarios();
    }
  }

  async function carregarHorarios(): Promise<void> {
    const servico = estado.servico;
    const data = estado.data;
    if (servico === null || data === null) {
      return;
    }
    const r = await pedir(
      `/api/publico/horarios?servico=${encodeURIComponent(servico.id)}&data=${encodeURIComponent(data)}`,
    );
    const corpo = exigirOk(r);
    if (estado.servico?.id !== servico.id || estado.data !== data) {
      return; // a pessoa trocou de dia ou de serviço: resposta velha
    }
    const dia = corpo as {
      situacao?: string;
      horarios?: string[];
      aviso?: string;
    } | null;
    if (dia?.situacao === "ok" && Array.isArray(dia.horarios)) {
      estado.horarios = dia.horarios;
      estado.avisoDoDia = "";
    } else {
      estado.horarios = [];
      estado.avisoDoDia = dia?.aviso ?? "Sem horários livres neste dia";
    }
    if (estado.hora !== null && !estado.horarios.includes(estado.hora)) {
      estado.hora = null;
    }
    desenhar();
  }

  async function confirmar(): Promise<void> {
    const { servico, data, hora } = estado;
    if (servico === null || data === null || hora === null) {
      return;
    }
    const r = await pedir("/api/publico/agendamentos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        servicoId: servico.id,
        data,
        hora,
        nome: estado.nome,
        whatsapp: digitos(estado.whatsapp),
      }),
    });
    if (estado.etapa === "sucesso") {
      return;
    }
    estado.enviando = false;
    if (r.status === 201) {
      const c = r.corpo as ConfirmacaoNaTela;
      estado.confirmacao = c;
      estado.erro = "";
      if (c.situacao === "aguardando-pagamento" && c.pix !== undefined) {
        comecarPagamento(c.pix);
        return;
      }
      estado.pago = false;
      estado.etapa = "sucesso";
      desenhar();
      return;
    }
    estado.erro = mensagemDeErro(r.corpo);
    if (r.status === 409) {
      // O horário foi ocupado ou deixou de existir: volta para escolher outro.
      estado.hora = null;
      estado.etapa = "quando";
      desenhar();
      await carregarDias();
      return;
    }
    desenhar();
  }

  // ---------- Pagamento ----------

  function comecarPagamento(pix: PixNaTela): void {
    estado.pix = pix;
    estado.prazo = Date.now() + pix.segundosRestantes * 1000;
    estado.prazoAcabou = false;
    estado.pago = false;
    estado.etapa = "pagamento";
    estado.rodada++;
    desenhar();
    const rodada = estado.rodada;
    depois(intervaloMs, () => {
      void acompanhar(rodada);
    });
    contarTempo(rodada);
  }

  function aindaPagando(rodada: number): boolean {
    return (
      rodada === estado.rodada &&
      estado.etapa === "pagamento" &&
      !estado.prazoAcabou
    );
  }

  /** Atualiza só o relógio, sem redesenhar a tela (não tira o foco). */
  function contarTempo(rodada: number): void {
    if (!aindaPagando(rodada)) {
      return;
    }
    const restam = (estado.prazo - Date.now()) / 1000;
    const relogio = raiz.querySelector(".prazo-relogio");
    if (relogio !== null) {
      relogio.textContent = relogioDe(restam);
    }
    depois(1000, () => {
      contarTempo(rodada);
    });
  }

  /** Pergunta ao servidor uma vez se o Pix já caiu. */
  async function consultar(rodada: number): Promise<void> {
    if (!aindaPagando(rodada)) {
      return;
    }
    const codigo = estado.confirmacao?.codigo ?? "";
    try {
      const r = await pedir(
        `/api/publico/reservas/${encodeURIComponent(codigo)}`,
      );
      if (aindaPagando(rodada) && r.status === 200) {
        tratarSituacao(r.corpo);
      }
    } catch {
      // Sem conexão por um instante: tenta de novo na próxima volta.
    }
  }

  /** Consulta de tempos em tempos (uma única repetição por reserva). */
  async function acompanhar(rodada: number): Promise<void> {
    await consultar(rodada);
    if (aindaPagando(rodada)) {
      depois(intervaloMs, () => {
        void acompanhar(rodada);
      });
    }
  }

  function tratarSituacao(corpo: unknown): void {
    const r = corpo as {
      situacao?: string;
      pix?: { segundosRestantes?: number };
    } | null;
    switch (r?.situacao) {
      case "confirmado":
        estado.pago = true;
        estado.etapa = "sucesso";
        avancarNoHistorico();
        desenhar();
        return;
      case "expirado":
      case "cancelado":
        estado.prazoAcabou = true;
        desenhar();
        return;
      case "em-revisao":
        estado.erro =
          "Recebemos um valor diferente do combinado. O estabelecimento vai conferir e falar com você.";
        estado.prazoAcabou = true;
        desenhar();
        return;
      default: {
        const s = r?.pix?.segundosRestantes;
        if (typeof s === "number") {
          estado.prazo = Date.now() + s * 1000;
        }
      }
    }
  }

  function simularPagamento(): void {
    const codigo = estado.confirmacao?.codigo ?? "";
    const rodada = estado.rodada;
    comConexao(async () => {
      exigirOk(
        await pedir(`/api/teste/pagar/${encodeURIComponent(codigo)}`, {
          method: "POST",
        }),
      );
      await consultar(rodada);
    });
  }

  function copiarCodigo(botaoCopiar: HTMLButtonElement): void {
    const codigo = estado.pix?.copiaECola ?? "";
    const avisar = (texto: string) => {
      botaoCopiar.textContent = texto;
      depois(2000, () => {
        botaoCopiar.textContent = "Copiar código";
      });
    };
    const area = janela?.navigator.clipboard;
    if (area === undefined) {
      selecionarCodigo();
      avisar("Selecione e copie");
      return;
    }
    area.writeText(codigo).then(
      () => {
        avisar("Copiado!");
      },
      () => {
        selecionarCodigo();
        avisar("Selecione e copie");
      },
    );
  }

  function selecionarCodigo(): void {
    const campoCodigo = raiz.querySelector<HTMLTextAreaElement>(
      "#campo-copia-e-cola",
    );
    campoCodigo?.focus();
    campoCodigo?.select();
  }

  function escolherOutroHorario(): void {
    estado.rodada++;
    estado.pix = null;
    estado.prazoAcabou = false;
    estado.confirmacao = null;
    estado.hora = null;
    estado.horarios = null;
    estado.erro = "";
    estado.etapa = "quando";
    desenhar();
    comConexao(carregarDias);
  }

  // ---------- Ações da pessoa ----------

  function escolherServico(s: ServicoNaTela): void {
    if (estado.servico?.id !== s.id) {
      estado.data = null;
      estado.hora = null;
      estado.horarios = null;
      estado.dias = null;
    }
    estado.servico = s;
    estado.erro = "";
    estado.etapa = "quando";
    avancarNoHistorico();
    desenhar();
    comConexao(carregarDias);
  }

  function escolherDia(data: string): void {
    if (estado.data !== data) {
      estado.hora = null;
      estado.horarios = null;
    }
    estado.data = data;
    estado.erro = "";
    desenhar();
    comConexao(carregarHorarios);
  }

  function escolherHora(hora: string): void {
    estado.hora = hora;
    estado.erro = "";
    estado.etapa = "dados";
    avancarNoHistorico();
    desenhar();
  }

  function voltar(): void {
    if (estado.etapa === "pagamento") {
      return; // a vaga está reservada: fica na tela do Pix
    }
    estado.erro = "";
    estado.tentarDeNovo = null;
    estado.etapa = estado.etapa === "dados" ? "quando" : "servico";
    desenhar();
  }

  function recomecar(): void {
    estado.servico = null;
    estado.data = null;
    estado.hora = null;
    estado.horarios = null;
    estado.dias = null;
    estado.confirmacao = null;
    estado.pix = null;
    estado.pago = false;
    estado.prazoAcabou = false;
    estado.rodada++;
    estado.erro = "";
    estado.etapa = "servico";
    desenhar();
    comConexao(carregarInicio);
  }

  // ---------- Desenho da tela ----------

  function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    atributos: Record<string, string> = {},
    ...filhos: (Node | string)[]
  ): HTMLElementTagNameMap[K] {
    const elemento = doc.createElement(tag);
    for (const [nome, valor] of Object.entries(atributos)) {
      elemento.setAttribute(nome, valor);
    }
    for (const filho of filhos) {
      elemento.append(
        typeof filho === "string" ? doc.createTextNode(filho) : filho,
      );
    }
    return elemento;
  }

  function botao(
    rotulo: string | Node[],
    aoClicar: () => void,
    atributos: Record<string, string> = {},
  ): HTMLButtonElement {
    const b = el("button", { type: "button", ...atributos });
    if (typeof rotulo === "string") {
      b.textContent = rotulo;
    } else {
      b.append(...rotulo);
    }
    b.addEventListener("click", aoClicar);
    return b;
  }

  function cabecalho(): HTMLElement {
    const nome = estado.negocio;
    const inicial = Array.from(nome.trim())[0]?.toUpperCase() ?? "•";
    return el(
      "header",
      { class: "marca" },
      el("div", { class: "marca-icone", "aria-hidden": "true" }, inicial),
      el(
        "div",
        {},
        el("h1", {}, nome),
        el("p", { class: "subtitulo" }, "Agende seu horário"),
      ),
    );
  }

  function progresso(): HTMLElement {
    const ordem: Etapa[] = temPreco(estado.servico)
      ? ["servico", "quando", "dados", "pagamento"]
      : ["servico", "quando", "dados"];
    const atual =
      estado.etapa === "sucesso" ? ordem.length : ordem.indexOf(estado.etapa);
    const barra = el("div", { class: "passos", "aria-hidden": "true" });
    for (let i = 0; i < ordem.length; i++) {
      barra.append(el("div", { class: i <= atual ? "passo feito" : "passo" }));
    }
    return barra;
  }

  function botaoTentarDeNovo(): HTMLElement[] {
    const repetir = estado.tentarDeNovo;
    return repetir === null
      ? []
      : [botao("Tentar de novo", repetir, { class: "principal tentar" })];
  }

  function telaServicos(): HTMLElement[] {
    const titulo = el("h2", {}, "Escolha o serviço");
    if (estado.servicos === null) {
      return [titulo, el("p", { class: "carregando" }, "Carregando…")];
    }
    if (estado.servicos.length === 0) {
      return [
        titulo,
        el("p", { class: "aviso" }, "Nenhum serviço disponível no momento"),
      ];
    }
    const lista = el("div", { class: "servicos" });
    for (const s of estado.servicos) {
      lista.append(
        botao(
          [
            el("span", { class: "servico-nome" }, s.nome),
            el("span", { class: "separador" }, " · "),
            el(
              "span",
              { class: "servico-duracao" },
              `${String(s.duracaoMinutos)} min`,
            ),
            ...(temPreco(s)
              ? [
                  el("span", { class: "separador" }, " · "),
                  el(
                    "span",
                    { class: "servico-preco" },
                    reais(s.precoCentavos ?? 0),
                  ),
                ]
              : []),
          ],
          () => {
            escolherServico(s);
          },
          { class: "servico", "data-servico": s.id },
        ),
      );
    }
    return [titulo, lista];
  }

  function telaQuando(): HTMLElement[] {
    const partes: HTMLElement[] = [
      botao("← Voltar", aoTocarVoltar, { class: "voltar" }),
      el("h2", {}, `Quando? · ${estado.servico?.nome ?? ""}`),
    ];
    if (estado.dias === null) {
      partes.push(el("p", { class: "carregando" }, "Carregando dias…"));
      return partes;
    }
    const faixa = el("div", {
      class: "dias",
      role: "group",
      "aria-label": "Dias",
    });
    for (const dia of estado.dias) {
      const [, mes = "1", numero = ""] = dia.data.split("-");
      const b = botao(
        [
          el("span", { class: "dia-semana" }, nomeDoDia(dia.semana)),
          el("span", { class: "dia-numero" }, numero),
          el("span", { class: "dia-mes" }, MESES[Number(mes) - 1] ?? ""),
        ],
        () => {
          escolherDia(dia.data);
        },
        {
          class: "dia",
          "data-data": dia.data,
          "aria-pressed": String(dia.data === estado.data),
          "aria-label": `${nomeDoDia(dia.semana)}, ${dataCurta(dia.data)}${dia.disponivel ? "" : ", sem horários"}`,
        },
      );
      b.disabled = !dia.disponivel;
      faixa.append(b);
    }
    partes.push(faixa);

    if (estado.data === null) {
      partes.push(
        el("p", { class: "aviso" }, "Escolha um dia para ver os horários."),
      );
      return partes;
    }
    if (estado.horarios === null) {
      partes.push(el("p", { class: "carregando" }, "Carregando horários…"));
      return partes;
    }
    if (estado.horarios.length === 0) {
      partes.push(el("p", { class: "aviso" }, estado.avisoDoDia));
      return partes;
    }
    const horas = el("div", {
      class: "horas",
      role: "group",
      "aria-label": "Horários",
    });
    for (const hora of estado.horarios) {
      horas.append(
        botao(
          hora,
          () => {
            escolherHora(hora);
          },
          {
            class: "hora",
            "data-hora": hora,
            "aria-pressed": String(hora === estado.hora),
          },
        ),
      );
    }
    partes.push(horas);
    return partes;
  }

  function resumo(): HTMLElement {
    const linha = (rotulo: string, valor: string) =>
      el("div", {}, el("dt", {}, rotulo), el("dd", {}, valor));
    const dia = estado.dias?.find((d) => d.data === estado.data);
    return el(
      "dl",
      { class: "resumo" },
      linha("Serviço", estado.servico?.nome ?? ""),
      linha("Dia", dataCurta(estado.data ?? "", dia?.semana)),
      linha("Horário", estado.hora ?? ""),
      ...(temPreco(estado.servico)
        ? [linha("Valor", reais(estado.servico?.precoCentavos ?? 0))]
        : []),
    );
  }

  function telaDados(): HTMLElement[] {
    const nome = el("input", {
      id: "campo-nome",
      type: "text",
      autocomplete: "name",
      maxlength: "80",
    });
    nome.value = estado.nome;
    const whats = el("input", {
      id: "campo-whatsapp",
      type: "tel",
      inputmode: "tel",
      autocomplete: "tel-national",
      placeholder: "(11) 91234-5678",
    });
    whats.value = estado.whatsapp;

    const rotuloBotao = temPreco(estado.servico)
      ? "Ir para o pagamento"
      : "Confirmar agendamento";
    const confirmarBotao = botao(
      rotuloBotao,
      () => {
        if (estado.enviando || confirmarBotao.disabled) {
          return;
        }
        travarEnvio();
        estado.erro = "";
        areaErro.textContent = "";
        confirmarBotao.disabled = true;
        confirmarBotao.textContent = temPreco(estado.servico)
          ? "Gerando o Pix…"
          : "Agendando…";
        comConexao(confirmar, travarEnvio);
      },
      { class: "principal" },
    );
    if (estado.enviando) {
      confirmarBotao.textContent = temPreco(estado.servico)
        ? "Gerando o Pix…"
        : "Agendando…";
    }
    const atualizarBotao = () => {
      const pronto =
        estado.nome.trim().length > 0 &&
        [10, 11].includes(digitos(estado.whatsapp).length);
      confirmarBotao.disabled = !pronto || estado.enviando;
    };
    nome.addEventListener("input", () => {
      estado.nome = nome.value;
      atualizarBotao();
    });
    whats.addEventListener("input", () => {
      whats.value = mascararWhatsApp(whats.value);
      estado.whatsapp = whats.value;
      atualizarBotao();
    });
    atualizarBotao();

    return [
      botao("← Voltar", aoTocarVoltar, { class: "voltar" }),
      el("h2", {}, "Seus dados"),
      el("section", { class: "cartao" }, resumo()),
      el(
        "div",
        { class: "campo" },
        el("label", { for: "campo-nome" }, "Seu nome"),
        nome,
      ),
      el(
        "div",
        { class: "campo" },
        el("label", { for: "campo-whatsapp" }, "WhatsApp"),
        whats,
        el(
          "p",
          { class: "dica" },
          "A confirmação e os lembretes chegam por aqui.",
        ),
      ),
      areaErro,
      confirmarBotao,
      ...botaoTentarDeNovo(),
    ];
  }

  function telaPagamento(): HTMLElement[] {
    const pix = estado.pix;
    if (pix === null) {
      return [];
    }
    if (estado.prazoAcabou) {
      return [
        el(
          "section",
          { class: "cartao" },
          el("h2", {}, "O prazo para pagar acabou"),
          el(
            "p",
            { class: "aviso" },
            "O horário foi liberado. Se você pagou agora há pouco, o valor volta para o seu Pix.",
          ),
        ),
        botao("Escolher outro horário", escolherOutroHorario, {
          class: "principal",
        }),
      ];
    }
    const codigo = el("textarea", {
      id: "campo-copia-e-cola",
      readonly: "",
      rows: "3",
      "aria-label": "Código Pix copia e cola",
    });
    codigo.value = pix.copiaECola;
    codigo.textContent = pix.copiaECola;
    const copiar = botao(
      "Copiar código",
      () => {
        copiar.blur();
        copiarCodigo(copiar);
      },
      { class: "principal" },
    );
    const restam = (estado.prazo - Date.now()) / 1000;
    const partes: HTMLElement[] = [
      el("h2", {}, "Pague com Pix"),
      el(
        "section",
        { class: "cartao pix" },
        el("p", { class: "pix-valor" }, reais(pix.valorCentavos)),
        el("img", {
          class: "pix-qr",
          src: `data:image/png;base64,${pix.qrCodeBase64}`,
          alt: "QR Code do Pix",
          width: "220",
          height: "220",
        }),
        el(
          "p",
          { class: "prazo" },
          "Seu horário fica reservado por ",
          el("strong", { class: "prazo-relogio" }, relogioDe(restam)),
        ),
        el("label", { for: "campo-copia-e-cola" }, "Pix copia e cola"),
        codigo,
        copiar,
        el(
          "p",
          { class: "dica" },
          "Assim que o pagamento cair, esta tela confirma sozinha.",
        ),
      ),
      resumo(),
    ];
    if (estado.modoTeste) {
      partes.push(
        botao("Simular pagamento (teste)", simularPagamento, {
          class: "secundario",
        }),
      );
    }
    return partes;
  }

  function telaSucesso(): HTMLElement[] {
    const c = estado.confirmacao;
    if (c === null) {
      return [];
    }
    const link = el("a", { class: "link" }, "Cancelar este horário");
    if (/^https?:\/\//.test(c.linkCancelar)) {
      link.setAttribute("href", c.linkCancelar);
    }
    const dia = estado.dias?.find((d) => d.data === c.data);
    return [
      el(
        "section",
        { class: "cartao" },
        el("div", { class: "sucesso-icone", "aria-hidden": "true" }, "✓"),
        el(
          "h2",
          {},
          estado.pago
            ? "Pagamento recebido! Horário confirmado"
            : "Horário marcado!",
        ),
        el(
          "dl",
          { class: "resumo" },
          el("div", {}, el("dt", {}, "Serviço"), el("dd", {}, c.servico)),
          el(
            "div",
            {},
            el("dt", {}, "Dia"),
            el("dd", {}, dataCurta(c.data, dia?.semana)),
          ),
          el("div", {}, el("dt", {}, "Horário"), el("dd", {}, c.hora)),
        ),
        el(
          "p",
          { class: "aviso" },
          "Você vai receber a confirmação no WhatsApp.",
        ),
        el("p", {}, link),
      ),
      botao("Marcar outro horário", recomecar, { class: "principal" }),
    ];
  }

  let etapaDesenhada: Etapa | null = null;

  /** Como achar de novo, depois de redesenhar, o elemento que estava em foco. */
  function chaveDoFoco(elemento: Element | null): string | null {
    if (elemento === null || !raiz.contains(elemento)) {
      return null;
    }
    for (const atributo of ["data-data", "data-hora", "data-servico", "id"]) {
      const valor = elemento.getAttribute(atributo);
      if (valor !== null && valor !== "") {
        return `[${atributo}="${valor.replace(/["\\]/g, "\\$&")}"]`;
      }
    }
    return null;
  }

  function desenhar(): void {
    const foco = doc.activeElement;
    const focoEstavaDentro = foco !== null && raiz.contains(foco);
    const chave = chaveDoFoco(foco);
    const mudouDeEtapa = etapaDesenhada !== estado.etapa;
    etapaDesenhada = estado.etapa;

    areaErro.textContent = estado.erro;
    const conteudo: HTMLElement[] = [cabecalho()];
    if (estado.etapa !== "sucesso") {
      conteudo.push(progresso());
    }
    if (estado.etapa !== "dados") {
      // No passo de dados, o erro fica junto do botão de confirmar.
      conteudo.push(areaErro, ...botaoTentarDeNovo());
    }
    switch (estado.etapa) {
      case "servico":
        conteudo.push(...telaServicos());
        break;
      case "quando":
        conteudo.push(...telaQuando());
        break;
      case "dados":
        conteudo.push(...telaDados());
        break;
      case "pagamento":
        conteudo.push(...telaPagamento());
        break;
      case "sucesso":
        conteudo.push(...telaSucesso());
        break;
    }
    raiz.replaceChildren(...conteudo);

    // Mantém quem usa teclado no lugar certo depois de redesenhar.
    if (!focoEstavaDentro) {
      return;
    }
    const mesmo =
      chave === null ? null : raiz.querySelector<HTMLElement>(chave);
    if (!mudouDeEtapa && mesmo !== null) {
      mesmo.focus();
      return;
    }
    const titulo = raiz.querySelector<HTMLElement>("h2");
    titulo?.setAttribute("tabindex", "-1");
    titulo?.focus();
  }

  desenhar();
  comConexao(carregarInicio);
}

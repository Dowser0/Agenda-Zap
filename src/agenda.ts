import { randomBytes, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  abrirBanco,
  numero,
  numeroOuNulo,
  texto,
  textoOuNulo,
  type Linha,
} from "./banco.js";
import { formatarReais, validarPreco } from "./dinheiro.js";
import { montarMensagem, type TipoMensagem } from "./mensagens.js";
import { falha, sucesso, type Resultado } from "./resultado.js";
import {
  dataValida,
  diaDaSemana,
  diasEntre,
  horaValida,
  inicioDoDiaSeguinte,
  instante,
  local,
  paraHora,
  paraMinutos,
  somarDias,
} from "./tempo.js";
import type {
  AgendaDoDia,
  AgendamentoNoPainel,
  AvisoDePagamento,
  Carteiro,
  Cobrador,
  CobrancaPix,
  Pendencias,
  PixParaPagar,
  ReservaNaTela,
  ConfigNegocio,
  Confirmacao,
  DiaDaFaixa,
  DiaNoLink,
  DiaSemana,
  Funcionamento,
  MensagemComFalha,
  PedidoAgendamento,
  Relogio,
  Servico,
} from "./tipos.js";
import {
  normalizarWhatsApp,
  validarDuracao,
  validarNomeCliente,
  validarNomeServico,
} from "./validacao.js";

export interface DependenciasAgenda {
  /** Caminho do arquivo SQLite, ou ":memory:". */
  banco: string;
  relogio: Relogio;
  carteiro: Carteiro;
  negocio: ConfigNegocio;
  /** Quem gera o Pix. Sem ele, serviços com preço não podem ser agendados. */
  cobrador?: Cobrador;
}

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
/** Os horários oferecidos começam de 30 em 30 minutos a partir da abertura. */
const INTERVALO_DA_GRADE = 30;
const MAX_TENTATIVAS = 3;
const ESPERA_ENTRE_TENTATIVAS = 5 * MINUTO;
const LEMBRETES = [
  { tipo: "lembrete-24h", antes: 24 * HORA },
  { tipo: "lembrete-2h", antes: 2 * HORA },
] as const;
const CODIGO_VALIDO = /^[A-Za-z0-9_-]{20,100}$/;

const AVISO_FECHADO = "Fechado neste dia";
const ERRO_OCUPADO = "Esse horário acabou de ser ocupado, escolha outro";
const ERRO_INDISPONIVEL = "Esse horário não está mais disponível";
const ERRO_JA_CANCELADO = "Este horário já foi cancelado";

type StatusDoAgendamento = "aguardando" | "ativo" | "cancelado" | "expirado";

interface Agendamento {
  id: string;
  servico: string;
  inicio: number;
  nome: string;
  whatsapp: string;
  codigo: string;
  status: StatusDoAgendamento;
  precoCentavos: number;
  pagoCentavos: number;
  cobrancaId: string | null;
  copiaECola: string | null;
  qrCode: string | null;
  expiraEm: number | null;
  revisao: string | null;
  devolucao: "nenhuma" | "feita" | "pendente";
}

/**
 * Condição SQL para um agendamento ocupar a vaga: confirmado, ou reservado
 * esperando o Pix dentro do prazo, ou com pagamento em revisão.
 */
const OCUPA_VAGA = `(status = 'ativo' OR (status = 'aguardando' AND (revisao IS NOT NULL OR expira_em > ?)))`;

const ERRO_PIX = "Não foi possível gerar o Pix. Tente de novo.";

export interface HorarioDoLink {
  negocio: string;
  servico: string;
  /** dd/mm/aaaa */
  data: string;
  hora: string;
  cancelado: boolean;
}

interface Regras {
  fuso: string;
  diasMaximos: number;
  antecedencia: number;
  maxPorNumero: number;
  limiteCancelamento: number;
  paraPagar: number;
}

export class Agenda {
  private readonly banco: DatabaseSync;
  private readonly relogio: Relogio;
  private readonly carteiro: Carteiro;
  private readonly negocio: ConfigNegocio;
  private readonly regras: Regras;
  private readonly cobrador: Cobrador | undefined;
  private readonly barbeiro: string | null;
  private fila: Promise<void> = Promise.resolve();

  constructor(deps: DependenciasAgenda) {
    this.banco = abrirBanco(deps.banco);
    this.relogio = deps.relogio;
    this.carteiro = deps.carteiro;
    this.negocio = deps.negocio;
    this.cobrador = deps.cobrador;
    const barbeiro =
      deps.negocio.whatsappBarbeiro === undefined
        ? null
        : normalizarWhatsApp(deps.negocio.whatsappBarbeiro);
    this.barbeiro = barbeiro?.ok === true ? barbeiro.valor : null;
    this.regras = {
      fuso: deps.negocio.fuso ?? "America/Sao_Paulo",
      diasMaximos: deps.negocio.diasMaximos ?? 30,
      antecedencia: (deps.negocio.antecedenciaMinutos ?? 30) * MINUTO,
      maxPorNumero: deps.negocio.maxAgendamentosPorNumero ?? 3,
      limiteCancelamento:
        (deps.negocio.limiteCancelamentoMinutos ?? 120) * MINUTO,
      paraPagar: (deps.negocio.minutosParaPagar ?? 15) * MINUTO,
    };
  }

  // ---------- Configuração ----------

  cadastrarServico(
    nome: string,
    duracaoMinutos: number,
    precoReais?: number,
  ): Resultado<Servico> {
    const nomeOk = validarNomeServico(nome);
    if (!nomeOk.ok) {
      return falha(nomeOk.erro);
    }
    const duracaoOk = validarDuracao(duracaoMinutos);
    if (!duracaoOk.ok) {
      return falha(duracaoOk.erro);
    }
    let preco = 0;
    if (precoReais !== undefined) {
      const precoOk = validarPreco(precoReais);
      if (!precoOk.ok) {
        return falha(precoOk.erro);
      }
      preco = precoOk.valor;
    }
    const id = randomUUID();
    this.banco
      .prepare(
        "INSERT INTO servicos (id, nome, duracao, preco) VALUES (?, ?, ?, ?)",
      )
      .run(id, nomeOk.valor, duracaoOk.valor, preco);
    return sucesso(
      paraServico({ id, nome: nomeOk.valor, duracao: duracaoOk.valor, preco }),
    );
  }

  listarServicos(): Servico[] {
    return this.banco
      .prepare("SELECT id, nome, duracao, preco FROM servicos ORDER BY rowid")
      .all()
      .map(paraServico);
  }

  definirFuncionamento(semana: Funcionamento): Resultado<null> {
    const linhas: [DiaSemana, number, number][] = [];
    for (const [dia, expediente] of Object.entries(semana) as [
      DiaSemana,
      Funcionamento[DiaSemana],
    ][]) {
      if (expediente === null || expediente === undefined) {
        continue;
      }
      if (!horaValida(expediente.abre) || !horaValida(expediente.fecha)) {
        return falha("Use horas no formato HH:MM, por exemplo 09:00");
      }
      const abre = paraMinutos(expediente.abre);
      const fecha = paraMinutos(expediente.fecha);
      if (fecha <= abre) {
        return falha("O fechamento deve ser depois da abertura");
      }
      linhas.push([dia, abre, fecha]);
    }
    this.emTransacao(() => {
      this.banco.exec("DELETE FROM funcionamento");
      const inserir = this.banco.prepare(
        "INSERT INTO funcionamento (dia, abre, fecha) VALUES (?, ?, ?)",
      );
      for (const linha of linhas) {
        inserir.run(...linha);
      }
    });
    return sucesso(null);
  }

  bloquearDia(data: string): Resultado<null> {
    if (!dataValida(data, this.regras.fuso)) {
      return falha("Data inválida");
    }
    this.banco
      .prepare("INSERT OR IGNORE INTO bloqueios (data) VALUES (?)")
      .run(data);
    return sucesso(null);
  }

  // ---------- Horários ----------

  horariosDoDia(servicoId: string, data: string): DiaNoLink {
    const servico = this.buscarServico(servicoId);
    if (servico === null) {
      return {
        situacao: "servico-inexistente",
        aviso: "Serviço não encontrado",
      };
    }
    const dia = this.diaAberto(data);
    if (dia.situacao !== "ok") {
      return dia;
    }
    const horarios = this.gradeDoDia(servico, data, dia, true);
    if (horarios.length === 0) {
      return { situacao: "lotado", aviso: "Sem horários livres neste dia" };
    }
    return { situacao: "ok", horarios };
  }

  /**
   * Os próximos dias que podem ser agendados, de hoje até o limite. Devolve
   * null se o serviço não existe.
   */
  diasDisponiveis(servicoId: string): DiaDaFaixa[] | null {
    const servico = this.buscarServico(servicoId);
    if (servico === null) {
      return null;
    }
    const { fuso, diasMaximos } = this.regras;
    const hoje = local(this.agora(), fuso).data;
    const dias: DiaDaFaixa[] = [];
    for (let i = 0; i <= diasMaximos; i++) {
      const data = somarDias(hoje, i, fuso);
      const dia = this.diaAberto(data);
      dias.push({
        data,
        semana: diaDaSemana(data, fuso) ?? "seg",
        // Basta saber se há pelo menos um horário livre.
        disponivel:
          dia.situacao === "ok" &&
          this.gradeDoDia(servico, data, dia, true, 1).length > 0,
      });
    }
    return dias;
  }

  get nomeDoNegocio(): string {
    return this.negocio.nome;
  }

  /** Confere se a data pode ser agendada e devolve o expediente dela. */
  private diaAberto(
    data: string,
  ):
    | { situacao: "ok"; abre: number; fecha: number }
    | Exclude<DiaNoLink, { situacao: "ok" }> {
    const { fuso, diasMaximos } = this.regras;
    const semana = diaDaSemana(data, fuso);
    const foraDoLimite = {
      situacao: "fora-do-limite",
      aviso: "Data indisponível para agendamento",
    } as const;
    if (semana === null) {
      return foraDoLimite;
    }
    const hoje = local(this.agora(), fuso).data;
    const distancia = diasEntre(hoje, data, fuso);
    if (distancia < 0 || distancia > diasMaximos) {
      return foraDoLimite;
    }
    const bloqueado = this.banco
      .prepare("SELECT 1 FROM bloqueios WHERE data = ?")
      .get(data);
    if (bloqueado !== undefined) {
      return { situacao: "bloqueado", aviso: AVISO_FECHADO };
    }
    const expediente = this.banco
      .prepare("SELECT abre, fecha FROM funcionamento WHERE dia = ?")
      .get(semana);
    if (expediente === undefined) {
      return { situacao: "fechado", aviso: AVISO_FECHADO };
    }
    return {
      situacao: "ok",
      abre: numero(expediente, "abre"),
      fecha: numero(expediente, "fecha"),
    };
  }

  /**
   * Horários de início possíveis no dia. Com `descontarOcupados`, tira os que
   * batem com agendamentos ativos.
   */
  private gradeDoDia(
    servico: Servico,
    data: string,
    expediente: { abre: number; fecha: number },
    descontarOcupados: boolean,
    /** Para de procurar depois de achar esta quantidade de horários. */
    limite = Number.POSITIVE_INFINITY,
  ): string[] {
    const { fuso, antecedencia } = this.regras;
    const maisCedo = this.agora() + antecedencia;
    const ocupados = descontarOcupados
      ? this.banco
          .prepare(
            `SELECT inicio, fim FROM agendamentos
             WHERE ${OCUPA_VAGA} AND inicio < ? AND fim > ?`,
          )
          .all(
            this.agora(),
            inicioDoDiaSeguinte(data, fuso),
            instante(data, 0, fuso),
          )
          .map((l) => ({ inicio: numero(l, "inicio"), fim: numero(l, "fim") }))
      : [];
    const horarios: string[] = [];
    for (
      let minuto = expediente.abre;
      minuto + servico.duracaoMinutos <= expediente.fecha;
      minuto += INTERVALO_DA_GRADE
    ) {
      const inicio = instante(data, minuto, fuso);
      const fim = inicio + servico.duracaoMinutos * MINUTO;
      if (inicio < maisCedo) {
        continue;
      }
      if (ocupados.some((o) => o.inicio < fim && o.fim > inicio)) {
        continue;
      }
      horarios.push(paraHora(minuto));
      if (horarios.length >= limite) {
        break;
      }
    }
    return horarios;
  }

  // ---------- Agendar ----------

  async agendar(pedido: PedidoAgendamento): Promise<Resultado<Confirmacao>> {
    const nome = validarNomeCliente(pedido.nome);
    if (!nome.ok) {
      return falha(nome.erro);
    }
    const whatsapp = normalizarWhatsApp(pedido.whatsapp);
    if (!whatsapp.ok) {
      return falha(whatsapp.erro);
    }
    const servico = this.buscarServico(pedido.servicoId);
    if (servico === null) {
      return falha("Serviço não encontrado");
    }
    const agora = this.agora();
    // Checagem e gravação dentro da mesma transação exclusiva do banco: dois
    // pedidos ao mesmo tempo (mesmo de processos diferentes) não pegam o mesmo
    // horário.
    const gravado = this.emTransacao((): Resultado<Agendamento> => {
      const futuros = this.banco
        .prepare(
          `SELECT COUNT(*) AS n FROM agendamentos
           WHERE whatsapp = ? AND ${OCUPA_VAGA} AND inicio > ?`,
        )
        .get(whatsapp.valor, agora, agora);
      if (
        futuros !== undefined &&
        numero(futuros, "n") >= this.regras.maxPorNumero
      ) {
        return falha(
          `Você já tem ${String(this.regras.maxPorNumero)} horários marcados. Cancele um para marcar outro`,
        );
      }
      const dia = this.diaAberto(pedido.data);
      if (dia.situacao !== "ok") {
        return falha(ERRO_INDISPONIVEL);
      }
      if (
        !this.gradeDoDia(servico, pedido.data, dia, true).includes(pedido.hora)
      ) {
        const existiria = this.gradeDoDia(servico, pedido.data, dia, false);
        return falha(
          existiria.includes(pedido.hora) ? ERRO_OCUPADO : ERRO_INDISPONIVEL,
        );
      }
      const inicio = instante(
        pedido.data,
        paraMinutos(pedido.hora),
        this.regras.fuso,
      );
      const cobra = servico.precoCentavos > 0;
      const agendamento: Agendamento = {
        id: randomUUID(),
        servico: servico.nome,
        inicio,
        nome: nome.valor,
        whatsapp: whatsapp.valor,
        codigo: randomBytes(32).toString("base64url"),
        status: cobra ? "aguardando" : "ativo",
        precoCentavos: servico.precoCentavos,
        pagoCentavos: 0,
        cobrancaId: null,
        copiaECola: null,
        qrCode: null,
        expiraEm: cobra ? agora + this.regras.paraPagar : null,
        revisao: null,
        devolucao: "nenhuma",
      };
      this.banco
        .prepare(
          `INSERT INTO agendamentos
             (id, servico_id, inicio, fim, nome, whatsapp, codigo, status,
              preco, expira_em)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          agendamento.id,
          servico.id,
          inicio,
          inicio + servico.duracaoMinutos * MINUTO,
          agendamento.nome,
          agendamento.whatsapp,
          agendamento.codigo,
          agendamento.status,
          agendamento.precoCentavos,
          agendamento.expiraEm,
        );
      if (!cobra) {
        this.enfileirarConfirmacao(agendamento, agora);
      }
      return sucesso(agendamento);
    });
    if (!gravado.ok) {
      return falha(gravado.erro);
    }
    const a = gravado.valor;
    const base = {
      id: a.id,
      servico: servico.nome,
      data: pedido.data,
      hora: pedido.hora,
      linkCancelar: this.linkCancelar(a.codigo),
      codigo: a.codigo,
    };
    if (a.status === "ativo") {
      await this.enviarSemFalhar();
      return sucesso({ ...base, situacao: "confirmado" });
    }

    // Serviço com preço: a vaga já está reservada; agora gera o Pix. Se o
    // serviço de Pix falhar, a reserva é desfeita.
    const cobranca = await this.gerarPix(a, servico.nome, pedido);
    if (cobranca === null) {
      this.banco.prepare("DELETE FROM agendamentos WHERE id = ?").run(a.id);
      return falha(ERRO_PIX);
    }
    this.banco
      .prepare(
        `UPDATE agendamentos SET cobranca_id = ?, copia_e_cola = ?, qr_code = ?
         WHERE id = ?`,
      )
      .run(cobranca.id, cobranca.copiaECola, cobranca.qrCodeBase64, a.id);
    const pix = this.pixParaPagar({
      ...a,
      copiaECola: cobranca.copiaECola,
      qrCode: cobranca.qrCodeBase64,
    });
    return sucesso({
      ...base,
      situacao: "aguardando-pagamento",
      ...(pix === undefined ? {} : { pix }),
    });
  }

  private async gerarPix(
    a: Agendamento,
    servico: string,
    pedido: PedidoAgendamento,
  ): Promise<CobrancaPix | null> {
    if (this.cobrador === undefined || a.expiraEm === null) {
      return null;
    }
    const [ano, mes, dia] = pedido.data.split("-");
    try {
      return await this.cobrador.criarCobranca({
        valorCentavos: a.precoCentavos,
        descricao: `${servico} — ${dia ?? ""}/${mes ?? ""}/${ano ?? ""} ${pedido.hora}`,
        referencia: a.id,
        expiraEm: new Date(a.expiraEm),
      });
    } catch (erro) {
      console.error(
        "Erro ao gerar Pix:",
        erro instanceof Error ? erro.message : "desconhecido",
      );
      return null;
    }
  }

  private pixParaPagar(a: Agendamento): PixParaPagar | undefined {
    if (a.copiaECola === null || a.qrCode === null || a.expiraEm === null) {
      return undefined;
    }
    return {
      copiaECola: a.copiaECola,
      qrCodeBase64: a.qrCode,
      valorCentavos: a.precoCentavos,
      expiraEm: new Date(a.expiraEm).toISOString(),
      segundosRestantes: Math.max(
        0,
        Math.floor((a.expiraEm - this.agora()) / 1000),
      ),
    };
  }

  /** Agendamento confirmado: avisa cliente e barbeiro e marca os lembretes. */
  private enfileirarConfirmacao(a: Agendamento, agora: number): void {
    const p = this.partes(a);
    if (a.pagoCentavos > 0) {
      this.enfileirar(
        a,
        a.whatsapp,
        "confirmacao-paga",
        [p.nome, p.valor, p.negocio, p.servico, p.quando, p.link],
        agora,
      );
    } else {
      this.enfileirar(
        a,
        a.whatsapp,
        "confirmacao",
        [p.nome, p.negocio, p.servico, p.quando, p.link],
        agora,
      );
    }
    if (this.barbeiro !== null) {
      if (a.pagoCentavos > 0) {
        this.enfileirar(
          a,
          this.barbeiro,
          "barbeiro-novo-pago",
          [p.nome, p.servico, p.quandoCurto, p.valor],
          agora,
        );
      } else {
        this.enfileirar(
          a,
          this.barbeiro,
          "barbeiro-novo",
          [p.nome, p.servico, p.quandoCurto],
          agora,
        );
      }
    }
    for (const lembrete of LEMBRETES) {
      // Com ">" (e não ">="), quem agenda exatamente 24h antes não recebe
      // o lembrete no mesmo instante da confirmação.
      const quando = a.inicio - lembrete.antes;
      if (quando > agora) {
        const parametros =
          lembrete.tipo === "lembrete-24h"
            ? [p.servico, p.negocio, p.quando, p.link]
            : [p.quando, p.servico, p.negocio, p.link];
        this.enfileirar(a, a.whatsapp, lembrete.tipo, parametros, quando);
      }
    }
  }

  /** Os pedaços de texto que entram nas mensagens. */
  private partes(a: Agendamento) {
    const { dataBr, hora, data } = local(a.inicio, this.regras.fuso);
    const semana = diaDaSemana(data, this.regras.fuso) ?? "";
    const [dd = "", mm = ""] = dataBr.split("/");
    return {
      nome: a.nome,
      servico: a.servico,
      negocio: this.negocio.nome,
      quando: `${dataBr} às ${hora}`,
      quandoCurto: `${semana === "sab" ? "sáb" : semana} ${dd}/${mm} às ${hora}`,
      link: this.linkCancelar(a.codigo),
      valor: formatarReais(
        a.pagoCentavos > 0 ? a.pagoCentavos : a.precoCentavos,
      ),
      telefone: this.negocio.telefone,
    };
  }

  /**
   * Envia o que estiver na hora, sem deixar um erro no envio desfazer o que já
   * foi gravado. O que não sair agora é tentado de novo depois.
   */
  private async enviarSemFalhar(): Promise<void> {
    try {
      await this.processarMensagens();
    } catch (erro) {
      console.error("Erro ao processar mensagens", erro);
    }
  }

  // ---------- Mensagens ----------

  /**
   * Envia as mensagens que já chegaram na hora. Pode ser chamada quantas vezes
   * quiser: cada mensagem sai uma vez só. Chamadas simultâneas entram em fila.
   */
  processarMensagens(): Promise<void> {
    const rodada = this.fila.then(async () => {
      await this.expirarReservas();
      await this.enviarPendentes();
    });
    this.fila = rodada.catch(() => undefined);
    return rodada;
  }

  /**
   * Mensagens criadas antes da versão com modelos da Meta não guardaram os
   * valores: eles são remontados a partir do agendamento.
   */
  private parametrosDaMensagem(
    id: number,
    tipo: string,
    guardados: string[],
  ): string[] {
    if (guardados.length > 0) {
      return guardados;
    }
    const linha = this.banco
      .prepare(
        `${SELECT_AGENDAMENTO} WHERE a.id = (SELECT agendamento_id FROM mensagens WHERE id = ?)`,
      )
      .get(id);
    if (linha === undefined) {
      return guardados;
    }
    const p = this.partes(paraAgendamento(linha));
    switch (tipo) {
      case "lembrete-24h":
        return [p.servico, p.negocio, p.quando, p.link];
      case "lembrete-2h":
        return [p.quando, p.servico, p.negocio, p.link];
      case "confirmacao":
        return [p.nome, p.negocio, p.servico, p.quando, p.link];
      case "cancelado-cliente":
        return [p.servico, p.negocio, p.quando];
      case "cancelado-dono":
        return [p.servico, p.negocio, p.quando, p.telefone];
      default:
        return guardados;
    }
  }

  private async enviarPendentes(): Promise<void> {
    const agora = this.agora();
    const pendentes = this.banco
      .prepare(
        `SELECT id FROM mensagens
         WHERE status = 'pendente' AND proxima <= ?
         ORDER BY enviar_em, id`,
      )
      .all(agora);
    const ids = pendentes.map((m) => numero(m, "id"));
    for (const id of ids) {
      // Relê e reserva a mensagem logo antes de enviar: se o agendamento foi
      // cancelado enquanto outra mensagem saía, o lembrete não vai.
      const msg = this.banco
        .prepare(
          `SELECT m.tipo, m.para, m.texto, m.parametros, m.tentativas, a.inicio,
                  a.status
           FROM mensagens m JOIN agendamentos a ON a.id = m.agendamento_id
           WHERE m.id = ? AND m.status = 'pendente'`,
        )
        .get(id);
      if (msg === undefined) {
        continue;
      }
      const tipo = texto(msg, "tipo");
      const faltam = numero(msg, "inicio") - agora;
      const lembreteInutil =
        tipo.startsWith("lembrete") &&
        (texto(msg, "status") !== "ativo" ||
          faltam <= 0 ||
          // Lembrete de 24h atrasado que já cairia junto com o de 2h.
          (tipo === "lembrete-24h" && faltam <= 2 * HORA));
      if (lembreteInutil) {
        this.banco
          .prepare("UPDATE mensagens SET status = 'descartada' WHERE id = ?")
          .run(id);
        continue;
      }
      this.banco
        .prepare("UPDATE mensagens SET status = 'enviando' WHERE id = ?")
        .run(id);
      const tentativas = numero(msg, "tentativas") + 1;
      try {
        await this.carteiro.enviar(texto(msg, "para"), {
          tipo,
          texto: texto(msg, "texto"),
          parametros: this.parametrosDaMensagem(
            id,
            tipo,
            lerParametros(texto(msg, "parametros")),
          ),
        });
        this.banco
          .prepare(
            "UPDATE mensagens SET status = 'enviada', tentativas = ? WHERE id = ?",
          )
          .run(tentativas, id);
      } catch {
        this.banco
          .prepare(
            "UPDATE mensagens SET status = ?, tentativas = ?, proxima = ? WHERE id = ?",
          )
          .run(
            tentativas >= MAX_TENTATIVAS ? "falhou" : "pendente",
            tentativas,
            agora + ESPERA_ENTRE_TENTATIVAS,
            id,
          );
      }
    }
  }

  mensagensComFalha(): MensagemComFalha[] {
    return this.banco
      .prepare(
        `SELECT agendamento_id, para, tipo, tentativas FROM mensagens
         WHERE status = 'falhou' ORDER BY enviar_em`,
      )
      .all()
      .map((l) => ({
        agendamentoId: texto(l, "agendamento_id"),
        para: texto(l, "para"),
        tipo: texto(l, "tipo"),
        tentativas: numero(l, "tentativas"),
      }));
  }

  private enfileirar(
    a: Agendamento,
    para: string,
    tipo: TipoMensagem,
    parametros: string[],
    quando: number,
  ): void {
    const mensagem = montarMensagem(tipo, parametros);
    this.banco
      .prepare(
        `INSERT INTO mensagens
           (agendamento_id, tipo, para, texto, parametros, enviar_em, proxima,
            status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pendente')`,
      )
      .run(
        a.id,
        tipo,
        para,
        mensagem.texto,
        JSON.stringify(mensagem.parametros),
        quando,
        quando,
      );
  }

  // ---------- Cancelar ----------

  /** Dados do horário para a página de cancelamento (sem cancelar nada). */
  consultarPeloLink(codigo: string): Resultado<HorarioDoLink> {
    if (!CODIGO_VALIDO.test(codigo)) {
      return falha("Link inválido");
    }
    const linha = this.banco
      .prepare(`${SELECT_AGENDAMENTO} WHERE a.codigo = ?`)
      .get(codigo);
    if (linha === undefined) {
      return falha("Link inválido");
    }
    const a = paraAgendamento(linha);
    const { dataBr, hora } = local(a.inicio, this.regras.fuso);
    return sucesso({
      negocio: this.negocio.nome,
      servico: a.servico,
      data: dataBr,
      hora,
      cancelado: this.encerrado(a),
    });
  }

  async cancelarPeloLink(codigo: string): Promise<Resultado<string>> {
    if (!CODIGO_VALIDO.test(codigo)) {
      return falha("Link inválido");
    }
    const linha = this.banco
      .prepare(`${SELECT_AGENDAMENTO} WHERE a.codigo = ?`)
      .get(codigo);
    if (linha === undefined) {
      return falha("Link inválido");
    }
    const a = paraAgendamento(linha);
    if (this.encerrado(a)) {
      return falha(ERRO_JA_CANCELADO);
    }
    // Uma reserva que ainda não foi paga pode ser liberada a qualquer hora.
    if (
      a.status === "ativo" &&
      a.inicio - this.agora() < this.regras.limiteCancelamento
    ) {
      const horas = String(this.regras.limiteCancelamento / HORA);
      return falha(
        `Para cancelar com menos de ${horas} horas, fale direto com o estabelecimento: ${this.negocio.telefone}`,
      );
    }
    await this.cancelar(a, "cliente");
    return sucesso("Seu horário foi cancelado");
  }

  async cancelarPeloDono(id: string): Promise<Resultado<null>> {
    const linha = this.banco
      .prepare(`${SELECT_AGENDAMENTO} WHERE a.id = ?`)
      .get(id);
    if (linha === undefined) {
      return falha("Agendamento não encontrado");
    }
    const a = paraAgendamento(linha);
    if (a.status === "cancelado" || a.status === "expirado") {
      return falha(ERRO_JA_CANCELADO);
    }
    if (a.inicio <= this.agora()) {
      return falha("Esse horário já passou");
    }
    await this.cancelar(a, "dono");
    return sucesso(null);
  }

  /** Cancelado, expirado ou reserva cujo prazo para pagar já acabou. */
  private encerrado(a: Agendamento): boolean {
    return (
      a.status === "cancelado" ||
      a.status === "expirado" ||
      (a.status === "aguardando" &&
        a.revisao === null &&
        a.pagoCentavos === 0 &&
        a.expiraEm !== null &&
        a.expiraEm <= this.agora())
    );
  }

  /**
   * Cancela, devolve o Pix se já foi pago e avisa cliente e barbeiro. Uma
   * reserva que ainda não foi paga só é liberada, sem mensagens.
   */
  private async cancelar(
    a: Agendamento,
    quem: "cliente" | "dono",
  ): Promise<void> {
    const estavaConfirmado = a.status === "ativo";
    this.emTransacao(() => {
      this.banco
        .prepare(
          `UPDATE agendamentos SET status = 'cancelado',
             devolucao = CASE WHEN pago > 0 THEN 'pendente' ELSE devolucao END
           WHERE id = ?`,
        )
        .run(a.id);
      this.banco
        .prepare(
          `UPDATE mensagens SET status = 'descartada'
           WHERE agendamento_id = ? AND status = 'pendente'`,
        )
        .run(a.id);
    });
    if (a.pagoCentavos === 0) {
      await this.cancelarCobranca(a.cobrancaId);
    }
    const devolucao = a.pagoCentavos > 0 ? await this.devolver(a) : "nenhuma";
    if (!estavaConfirmado) {
      return;
    }
    const p = this.partes(a);
    const agora = this.agora();
    if (quem === "cliente") {
      if (devolucao === "feita") {
        this.enfileirar(
          a,
          a.whatsapp,
          "cancelado-cliente-devolvido",
          [p.valor, p.servico, p.negocio, p.quando],
          agora,
        );
      } else if (devolucao === "pendente") {
        this.enfileirar(
          a,
          a.whatsapp,
          "cancelado-cliente-devolucao-pendente",
          [p.servico, p.negocio, p.quando, p.valor],
          agora,
        );
      } else {
        this.enfileirar(
          a,
          a.whatsapp,
          "cancelado-cliente",
          [p.servico, p.negocio, p.quando],
          agora,
        );
      }
    } else if (devolucao === "feita") {
      this.enfileirar(
        a,
        a.whatsapp,
        "cancelado-dono-devolvido",
        [p.servico, p.negocio, p.quando, p.valor, p.telefone],
        agora,
      );
    } else if (devolucao === "pendente") {
      this.enfileirar(
        a,
        a.whatsapp,
        "cancelado-dono-devolucao-pendente",
        [p.servico, p.negocio, p.quando, p.valor, p.telefone],
        agora,
      );
    } else {
      this.enfileirar(
        a,
        a.whatsapp,
        "cancelado-dono",
        [p.servico, p.negocio, p.quando, p.telefone],
        agora,
      );
    }
    if (this.barbeiro !== null) {
      this.enfileirar(
        a,
        this.barbeiro,
        "barbeiro-cancelado",
        [p.nome, p.servico, p.quandoCurto],
        agora,
      );
    }
    await this.enviarSemFalhar();
  }

  /** Tira do ar um Pix que não foi pago, para ninguém pagar depois. */
  private async cancelarCobranca(cobrancaId: string | null): Promise<void> {
    if (cobrancaId === null || this.cobrador?.cancelar === undefined) {
      return;
    }
    try {
      await this.cobrador.cancelar(cobrancaId);
    } catch (erro) {
      // Se não der, tudo bem: um pagamento que chegar depois é devolvido.
      console.error(
        "Não foi possível cancelar a cobrança:",
        erro instanceof Error ? erro.message : "desconhecido",
      );
    }
  }

  /**
   * Marca como expiradas as reservas cujo prazo para pagar acabou e tira o
   * Pix delas do ar.
   */
  async expirarReservas(): Promise<void> {
    const vencidas = this.banco
      .prepare(
        `SELECT id, cobranca_id FROM agendamentos
         WHERE status = 'aguardando' AND revisao IS NULL AND pago = 0
           AND expira_em IS NOT NULL AND expira_em <= ?`,
      )
      .all(this.agora());
    for (const v of vencidas) {
      const r = this.banco
        .prepare(
          `UPDATE agendamentos SET status = 'expirado'
           WHERE id = ? AND status = 'aguardando' AND pago = 0`,
        )
        .run(texto(v, "id"));
      if (Number(r.changes) > 0) {
        await this.cancelarCobranca(textoOuNulo(v, "cobranca_id"));
      }
    }
  }

  /**
   * Pede a devolução do Pix. Antes de chamar, a reserva já está marcada como
   * devolução "pendente" (assim, se o programa parar no meio, ela aparece no
   * painel). Só vira "feita" quando o serviço de Pix confirma.
   */
  private async devolver(a: Agendamento): Promise<"feita" | "pendente"> {
    if (this.cobrador === undefined || a.cobrancaId === null) {
      return "pendente";
    }
    try {
      await this.cobrador.devolver(a.cobrancaId);
    } catch (erro) {
      console.error(
        "Devolução recusada:",
        erro instanceof Error ? erro.message : "desconhecido",
      );
      return "pendente";
    }
    this.banco
      .prepare("UPDATE agendamentos SET devolucao = 'feita' WHERE id = ?")
      .run(a.id);
    return "feita";
  }

  // ---------- Pagamento ----------

  /**
   * Aviso do serviço de Pix de que uma cobrança foi paga. Pode chegar repetido
   * ou atrasado: cada aviso é processado uma vez só.
   */
  async registrarPagamento(aviso: AvisoDePagamento): Promise<void> {
    if (aviso.valorCentavos <= 0) {
      return;
    }
    const agora = this.agora();
    // Tudo que muda o banco acontece numa transação só, junto com o registro
    // do aviso: se algo falhar, nada fica gravado e o Asaas manda de novo.
    const depois = this.emTransacao(
      ():
        | { acao: "nada" }
        | { acao: "confirmar" }
        | {
            acao: "devolver";
            a: Agendamento;
            motivo: "prazo" | "cancelado";
          } => {
        const novo = this.banco
          .prepare("INSERT OR IGNORE INTO eventos_pagamento (id) VALUES (?)")
          .run(aviso.eventoId);
        if (Number(novo.changes) === 0) {
          return { acao: "nada" };
        }
        const linha = this.banco
          .prepare(`${SELECT_AGENDAMENTO} WHERE a.cobranca_id = ?`)
          .get(aviso.cobrancaId);
        if (linha === undefined) {
          return { acao: "nada" };
        }
        const a = paraAgendamento(linha);
        if (a.pagoCentavos > 0) {
          return { acao: "nada" }; // essa cobrança já foi paga e tratada
        }
        const pago = { ...a, pagoCentavos: aviso.valorCentavos };
        const dentroDoPrazo =
          a.status === "aguardando" &&
          (a.expiraEm === null || a.expiraEm > agora);
        if (!dentroDoPrazo) {
          // Pagou depois do prazo (ou de cancelar): a vaga já foi liberada.
          // A devolução fica "pendente" até o Asaas confirmar.
          this.banco
            .prepare(
              `UPDATE agendamentos SET pago = ?, devolucao = 'pendente',
               status = CASE WHEN status = 'aguardando' THEN 'expirado' ELSE status END
             WHERE id = ?`,
            )
            .run(aviso.valorCentavos, a.id);
          return {
            acao: "devolver",
            a: pago,
            motivo: a.status === "cancelado" ? "cancelado" : "prazo",
          };
        }
        if (aviso.valorCentavos !== a.precoCentavos) {
          this.banco
            .prepare(
              "UPDATE agendamentos SET pago = ?, revisao = ? WHERE id = ?",
            )
            .run(
              aviso.valorCentavos,
              `Pago ${formatarReais(aviso.valorCentavos)}, esperado ${formatarReais(a.precoCentavos)}`,
              a.id,
            );
          return { acao: "nada" };
        }
        this.banco
          .prepare(
            "UPDATE agendamentos SET status = 'ativo', pago = ? WHERE id = ?",
          )
          .run(aviso.valorCentavos, a.id);
        this.enfileirarConfirmacao({ ...pago, status: "ativo" }, agora);
        return { acao: "confirmar" };
      },
    );

    if (depois.acao === "confirmar") {
      await this.enviarSemFalhar();
      return;
    }
    if (depois.acao !== "devolver") {
      return;
    }
    const { a, motivo } = depois;
    const resultado = await this.devolver(a);
    const p = this.partes(a);
    const tipo =
      motivo === "cancelado"
        ? resultado === "feita"
          ? "pagamento-apos-cancelar"
          : "pagamento-apos-cancelar-pendente"
        : resultado === "feita"
          ? "pagamento-atrasado"
          : "pagamento-atrasado-pendente";
    this.enfileirar(a, a.whatsapp, tipo, [p.negocio, p.valor], agora);
    await this.enviarSemFalhar();
  }

  /** Situação de uma reserva, para a tela do cliente acompanhar o Pix. */
  situacaoDaReserva(codigo: string): Resultado<ReservaNaTela> {
    if (!CODIGO_VALIDO.test(codigo)) {
      return falha("Link inválido");
    }
    const linha = this.banco
      .prepare(`${SELECT_AGENDAMENTO} WHERE a.codigo = ?`)
      .get(codigo);
    if (linha === undefined) {
      return falha("Link inválido");
    }
    const a = paraAgendamento(linha);
    const { data, hora } = local(a.inicio, this.regras.fuso);
    const base = {
      servico: a.servico,
      data,
      hora,
      valorCentavos: a.precoCentavos,
    };
    if (a.status === "aguardando") {
      if (a.revisao !== null) {
        return sucesso({ ...base, situacao: "em-revisao" });
      }
      if (a.expiraEm !== null && a.expiraEm <= this.agora()) {
        return sucesso({ ...base, situacao: "expirado" });
      }
      const pix = this.pixParaPagar(a);
      return sucesso({
        ...base,
        situacao: "aguardando-pagamento",
        ...(pix === undefined ? {} : { pix }),
      });
    }
    return sucesso({
      ...base,
      situacao:
        a.status === "ativo"
          ? "confirmado"
          : a.status === "expirado"
            ? "expirado"
            : "cancelado",
    });
  }

  /** Para o modo de teste: a cobrança de uma reserva. */
  cobrancaDaReserva(codigo: string): string | null {
    if (!CODIGO_VALIDO.test(codigo)) {
      return null;
    }
    const linha = this.banco
      .prepare("SELECT cobranca_id FROM agendamentos WHERE codigo = ?")
      .get(codigo);
    return linha === undefined ? null : textoOuNulo(linha, "cobranca_id");
  }

  /** O que o dono precisa resolver. */
  pendencias(): Pendencias {
    const revisar = this.banco
      .prepare(
        `SELECT id, nome, preco, pago FROM agendamentos
         WHERE revisao IS NOT NULL AND status = 'aguardando' ORDER BY inicio`,
      )
      .all()
      .map((l) => ({
        agendamentoId: texto(l, "id"),
        cliente: texto(l, "nome"),
        esperadoCentavos: numero(l, "preco"),
        pagoCentavos: numero(l, "pago"),
      }));
    const devolucoes = this.banco
      .prepare(
        `SELECT id, nome, pago FROM agendamentos
         WHERE devolucao = 'pendente' ORDER BY inicio`,
      )
      .all()
      .map((l) => ({
        agendamentoId: texto(l, "id"),
        cliente: texto(l, "nome"),
        valorCentavos: numero(l, "pago"),
      }));
    const avisos: string[] = [];
    if (devolucoes.length > 0) {
      avisos.push(
        "Antes de devolver à mão, confira no Asaas se a devolução já não foi feita",
      );
    }
    if (this.barbeiro === null) {
      avisos.push("Cadastre o WhatsApp do barbeiro");
    }
    return {
      pagamentosParaRevisar: revisar,
      devolucoesPendentes: devolucoes,
      avisos,
    };
  }

  // ---------- Painel ----------

  agendaDoDia(data: string): AgendaDoDia {
    const { fuso } = this.regras;
    if (!dataValida(data, fuso)) {
      return { ativos: [], cancelados: [] };
    }
    const linhas = this.banco
      .prepare(
        `${SELECT_AGENDAMENTO} WHERE a.inicio >= ? AND a.inicio < ? ORDER BY a.inicio`,
      )
      .all(instante(data, 0, fuso), inicioDoDiaSeguinte(data, fuso))
      .map(paraAgendamento);
    const paraPainel = (a: Agendamento): AgendamentoNoPainel => ({
      id: a.id,
      hora: local(a.inicio, fuso).hora,
      servico: a.servico,
      cliente: a.nome,
      whatsapp: a.whatsapp,
    });
    return {
      ativos: linhas.filter((a) => a.status === "ativo").map(paraPainel),
      cancelados: linhas
        .filter((a) => a.status === "cancelado")
        .map(paraPainel),
    };
  }

  fechar(): void {
    this.banco.close();
  }

  // ---------- Auxiliares ----------

  private agora(): number {
    return this.relogio.agora().getTime();
  }

  private linkCancelar(codigo: string): string {
    return `${this.negocio.urlBase.replace(/\/+$/, "")}/cancelar/${codigo}`;
  }

  private buscarServico(id: string): Servico | null {
    const linha = this.banco
      .prepare("SELECT id, nome, duracao, preco FROM servicos WHERE id = ?")
      .get(id);
    return linha === undefined ? null : paraServico(linha);
  }

  private emTransacao<T>(acao: () => T): T {
    this.banco.exec("BEGIN IMMEDIATE");
    try {
      const resultado = acao();
      this.banco.exec("COMMIT");
      return resultado;
    } catch (erro) {
      this.banco.exec("ROLLBACK");
      throw erro;
    }
  }
}

const SELECT_AGENDAMENTO = `
  SELECT a.id, s.nome AS servico, a.inicio, a.nome, a.whatsapp, a.codigo,
         a.status, a.preco, a.pago, a.cobranca_id, a.copia_e_cola, a.qr_code,
         a.expira_em, a.revisao, a.devolucao
  FROM agendamentos a JOIN servicos s ON s.id = a.servico_id`;

function paraServico(linha: Linha): Servico {
  const duracao = numero(linha, "duracao");
  const nome = texto(linha, "nome");
  const preco = numero(linha, "preco");
  const rotulo = `${nome} — ${String(duracao)} min`;
  return {
    id: texto(linha, "id"),
    nome,
    duracaoMinutos: duracao,
    precoCentavos: preco,
    rotulo: preco > 0 ? `${rotulo} — ${formatarReais(preco)}` : rotulo,
  };
}

const STATUS: readonly StatusDoAgendamento[] = [
  "aguardando",
  "ativo",
  "cancelado",
  "expirado",
];

function paraAgendamento(linha: Linha): Agendamento {
  const status =
    STATUS.find((st) => st === texto(linha, "status")) ?? "cancelado";
  const devolucao = texto(linha, "devolucao");
  return {
    id: texto(linha, "id"),
    servico: texto(linha, "servico"),
    inicio: numero(linha, "inicio"),
    nome: texto(linha, "nome"),
    whatsapp: texto(linha, "whatsapp"),
    codigo: texto(linha, "codigo"),
    status,
    precoCentavos: numero(linha, "preco"),
    pagoCentavos: numero(linha, "pago"),
    cobrancaId: textoOuNulo(linha, "cobranca_id"),
    copiaECola: textoOuNulo(linha, "copia_e_cola"),
    qrCode: textoOuNulo(linha, "qr_code"),
    expiraEm: numeroOuNulo(linha, "expira_em"),
    revisao: textoOuNulo(linha, "revisao"),
    devolucao:
      devolucao === "feita" || devolucao === "pendente" ? devolucao : "nenhuma",
  };
}

function lerParametros(json: string): string[] {
  try {
    const valor: unknown = JSON.parse(json);
    return Array.isArray(valor)
      ? valor.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

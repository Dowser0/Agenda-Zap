export type DiaSemana = "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";

export interface Expediente {
  abre: string;
  fecha: string;
}

/** Um dia sem expediente (ausente ou null) é um dia fechado. */
export type Funcionamento = Partial<Record<DiaSemana, Expediente | null>>;

export interface Servico {
  id: string;
  nome: string;
  duracaoMinutos: number;
  /** 0 = serviço sem cobrança antecipada. */
  precoCentavos: number;
  rotulo: string;
}

export interface ConfigNegocio {
  nome: string;
  /** Número do negócio, mostrado quando o cliente precisa falar direto com ele. */
  telefone: string;
  /** Endereço público do sistema, usado nos links de cancelamento. */
  urlBase: string;
  fuso?: string;
  diasMaximos?: number;
  antecedenciaMinutos?: number;
  maxAgendamentosPorNumero?: number;
  limiteCancelamentoMinutos?: number;
  /** WhatsApp do barbeiro, que recebe os avisos de agendamento. */
  whatsappBarbeiro?: string;
  /** Quanto tempo a vaga fica reservada esperando o Pix. */
  minutosParaPagar?: number;
}

export interface Relogio {
  agora(): Date;
}

/** Quem entrega as mensagens de WhatsApp. Nos testes, um carteiro falso. */
export interface MensagemWhatsApp {
  /** Tipo da mensagem; também escolhe o modelo aprovado na Meta. */
  tipo: string;
  /** Texto completo, para o log e para o modo de teste. */
  texto: string;
  /** Valores que entram no modelo aprovado, na ordem {{1}}, {{2}}… */
  parametros: string[];
}

export interface Carteiro {
  enviar(para: string, mensagem: MensagemWhatsApp): Promise<void>;
}

export interface PedidoCobranca {
  valorCentavos: number;
  descricao: string;
  /** Nosso id do agendamento, para achar a cobrança depois. */
  referencia: string;
  expiraEm: Date;
}

export interface CobrancaPix {
  id: string;
  copiaECola: string;
  /** Imagem PNG do QR Code em base64 (sem o prefixo data:). */
  qrCodeBase64: string;
}

/** Quem gera o Pix e devolve o dinheiro (Asaas, ou um simulado). */
export interface Cobrador {
  criarCobranca(pedido: PedidoCobranca): Promise<CobrancaPix>;
  devolver(cobrancaId: string): Promise<void>;
  /** Tira do ar um Pix não pago (prazo acabou ou reserva cancelada). */
  cancelar?(cobrancaId: string): Promise<void>;
}

export interface AvisoDePagamento {
  /** Id do aviso no serviço de Pix, para não processar duas vezes. */
  eventoId: string;
  cobrancaId: string;
  valorCentavos: number;
}

export interface PixParaPagar {
  copiaECola: string;
  qrCodeBase64: string;
  valorCentavos: number;
  /** Instante ISO em que a reserva expira. */
  expiraEm: string;
  /** Segundos que faltam, pelo relógio do servidor. */
  segundosRestantes: number;
}

export type SituacaoDaReserva =
  | "aguardando-pagamento"
  | "em-revisao"
  | "confirmado"
  | "expirado"
  | "cancelado";

export interface ReservaNaTela {
  situacao: SituacaoDaReserva;
  servico: string;
  data: string;
  hora: string;
  valorCentavos: number;
  pix?: PixParaPagar;
}

export interface Pendencias {
  pagamentosParaRevisar: {
    agendamentoId: string;
    cliente: string;
    esperadoCentavos: number;
    pagoCentavos: number;
  }[];
  devolucoesPendentes: {
    agendamentoId: string;
    cliente: string;
    valorCentavos: number;
  }[];
  avisos: string[];
}

export type DiaNoLink =
  | { situacao: "ok"; horarios: string[] }
  | {
      situacao:
        | "fechado"
        | "bloqueado"
        | "fora-do-limite"
        | "lotado"
        | "servico-inexistente";
      aviso: string;
    };

export interface PedidoAgendamento {
  servicoId: string;
  data: string;
  hora: string;
  nome: string;
  whatsapp: string;
}

export interface Confirmacao {
  id: string;
  situacao: "confirmado" | "aguardando-pagamento";
  /** Código secreto do agendamento (o mesmo do link de cancelar). */
  codigo: string;
  pix?: PixParaPagar;
  servico: string;
  data: string;
  hora: string;
  linkCancelar: string;
}

export interface AgendamentoNoPainel {
  id: string;
  hora: string;
  servico: string;
  cliente: string;
  whatsapp: string;
}

export interface AgendaDoDia {
  ativos: AgendamentoNoPainel[];
  cancelados: AgendamentoNoPainel[];
}

export interface MensagemComFalha {
  agendamentoId: string;
  para: string;
  tipo: string;
  tentativas: number;
}

export interface DiaDaFaixa {
  data: string;
  semana: DiaSemana;
  disponivel: boolean;
}

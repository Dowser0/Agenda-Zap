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
}

export interface Relogio {
  agora(): Date;
}

/** Quem entrega as mensagens de WhatsApp. Nos testes, um carteiro falso. */
export interface Carteiro {
  enviar(para: string, texto: string): Promise<void>;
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

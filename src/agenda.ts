import type { Resultado } from "./resultado.js";
import type {
  AgendaDoDia,
  Carteiro,
  ConfigNegocio,
  Confirmacao,
  DiaNoLink,
  Funcionamento,
  MensagemComFalha,
  PedidoAgendamento,
  Relogio,
  Servico,
} from "./tipos.js";

export interface DependenciasAgenda {
  /** Caminho do arquivo SQLite, ou ":memory:". */
  banco: string;
  relogio: Relogio;
  carteiro: Carteiro;
  negocio: ConfigNegocio;
}

export class Agenda {
  constructor(_deps: DependenciasAgenda) {
    throw new Error("não implementado");
  }

  cadastrarServico(_nome: string, _duracaoMinutos: number): Resultado<Servico> {
    throw new Error("não implementado");
  }

  listarServicos(): Servico[] {
    throw new Error("não implementado");
  }

  definirFuncionamento(_semana: Funcionamento): Resultado<null> {
    throw new Error("não implementado");
  }

  bloquearDia(_data: string): Resultado<null> {
    throw new Error("não implementado");
  }

  horariosDoDia(_servicoId: string, _data: string): DiaNoLink {
    throw new Error("não implementado");
  }

  agendar(_pedido: PedidoAgendamento): Promise<Resultado<Confirmacao>> {
    throw new Error("não implementado");
  }

  processarMensagens(): Promise<void> {
    throw new Error("não implementado");
  }

  cancelarPeloLink(_codigo: string): Promise<Resultado<string>> {
    throw new Error("não implementado");
  }

  cancelarPeloDono(_id: string): Promise<Resultado<null>> {
    throw new Error("não implementado");
  }

  agendaDoDia(_data: string): AgendaDoDia {
    throw new Error("não implementado");
  }

  mensagensComFalha(): MensagemComFalha[] {
    throw new Error("não implementado");
  }

  fechar(): void {
    throw new Error("não implementado");
  }
}

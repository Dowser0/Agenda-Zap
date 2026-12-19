import { Agenda } from "../src/agenda.js";
import type {
  Carteiro,
  CobrancaPix,
  Cobrador,
  Funcionamento,
  MensagemWhatsApp,
  PedidoCobranca,
  Relogio,
} from "../src/tipos.js";

/** Converte uma hora local de São Paulo (UTC−3, sem horário de verão) num instante. */
export function emSaoPaulo(dataHora: string): Date {
  return new Date(`${dataHora}:00-03:00`);
}

export class RelogioFalso implements Relogio {
  constructor(private atual: Date) {}
  agora(): Date {
    return new Date(this.atual.getTime());
  }
  irPara(dataHora: string): void {
    this.atual = emSaoPaulo(dataHora);
  }
  definir(instante: Date): void {
    this.atual = instante;
  }
}

export interface MensagemEnviada {
  para: string;
  texto: string;
}

/** Carteiro falso: só anota as mensagens. Pode ser mandado falhar. */
export class CarteiroFalso implements Carteiro {
  enviadas: MensagemEnviada[] = [];
  /** As mensagens completas (tipo e parâmetros do modelo). */
  completas: (MensagemWhatsApp & { para: string })[] = [];
  tentativas = 0;
  foraDoAr = false;
  /** Chamado no meio de cada envio, para simular algo acontecendo ao mesmo tempo. */
  aoEnviar: (() => void) | undefined;
  enviar(para: string, mensagem: MensagemWhatsApp): Promise<void> {
    this.tentativas += 1;
    this.aoEnviar?.();
    if (this.foraDoAr) {
      return Promise.reject(new Error("WhatsApp fora do ar"));
    }
    this.enviadas.push({ para, texto: mensagem.texto });
    this.completas.push({ para, ...mensagem });
    return Promise.resolve();
  }
}

/** Serviço de Pix falso: anota cobranças e devoluções. Pode falhar. */
export class CobradorFalso implements Cobrador {
  cobrancas: (PedidoCobranca & CobrancaPix)[] = [];
  devolucoes: string[] = [];
  foraDoAr = false;
  devolucaoFalha = false;
  /** Devolução que nunca responde (o programa "cai" no meio). */
  devolucaoTravada = false;
  canceladas: string[] = [];
  cancelar(cobrancaId: string): Promise<void> {
    this.canceladas.push(cobrancaId);
    return Promise.resolve();
  }
  criarCobranca(pedido: PedidoCobranca): Promise<CobrancaPix> {
    if (this.foraDoAr) {
      return Promise.reject(new Error("Pix fora do ar"));
    }
    const n = this.cobrancas.length + 1;
    const cobranca = {
      id: `pay_${String(n)}`,
      copiaECola: `00020126PIXFALSO${String(n)}`,
      qrCodeBase64: "iVBORw0KGgo=",
    };
    this.cobrancas.push({ ...pedido, ...cobranca });
    return Promise.resolve(cobranca);
  }
  devolver(cobrancaId: string): Promise<void> {
    if (this.devolucaoFalha) {
      return Promise.reject(new Error("Devolução recusada"));
    }
    if (this.devolucaoTravada) {
      return new Promise(() => undefined);
    }
    this.devolucoes.push(cobrancaId);
    return Promise.resolve();
  }
}

export const FUNCIONAMENTO_PADRAO: Funcionamento = {
  seg: { abre: "09:00", fecha: "18:00" },
  ter: { abre: "09:00", fecha: "18:00" },
  qua: { abre: "09:00", fecha: "18:00" },
  qui: { abre: "09:00", fecha: "18:00" },
  sex: { abre: "09:00", fecha: "18:00" },
  sab: { abre: "09:00", fecha: "13:00" },
  dom: null,
};

export interface Cenario {
  agenda: Agenda;
  relogio: RelogioFalso;
  carteiro: CarteiroFalso;
  cobrador: CobradorFalso;
}

export function criarCenario(opcoes?: {
  agora?: string;
  agoraExato?: Date;
  fuso?: string;
  nomeNegocio?: string;
  whatsappBarbeiro?: string;
  banco?: string;
  funcionamento?: Funcionamento;
}): Cenario {
  const relogio = new RelogioFalso(
    opcoes?.agoraExato ?? emSaoPaulo(opcoes?.agora ?? "2026-12-19T08:00"),
  );
  const carteiro = new CarteiroFalso();
  const cobrador = new CobradorFalso();
  const agenda = new Agenda({
    banco: opcoes?.banco ?? ":memory:",
    relogio,
    carteiro,
    cobrador,
    negocio: {
      nome: opcoes?.nomeNegocio ?? "Barbearia do Zé",
      telefone: "+5511933334444",
      urlBase: "https://agenda.exemplo.com",
      ...(opcoes?.fuso === undefined ? {} : { fuso: opcoes.fuso }),
      ...(opcoes?.whatsappBarbeiro === undefined
        ? {}
        : { whatsappBarbeiro: opcoes.whatsappBarbeiro }),
    },
  });
  const funcionamento = agenda.definirFuncionamento(
    opcoes?.funcionamento ?? FUNCIONAMENTO_PADRAO,
  );
  if (!funcionamento.ok) {
    throw new Error(funcionamento.erro);
  }
  return { agenda, relogio, carteiro, cobrador };
}

export function servico(agenda: Agenda, nome: string, minutos: number): string {
  const r = agenda.cadastrarServico(nome, minutos);
  if (!r.ok) {
    throw new Error(r.erro);
  }
  return r.valor.id;
}

export async function marcar(
  agenda: Agenda,
  servicoId: string,
  data: string,
  hora: string,
  whatsapp = "11912345678",
  nome = "João",
): Promise<string> {
  const r = await agenda.agendar({ servicoId, data, hora, nome, whatsapp });
  if (!r.ok) {
    throw new Error(r.erro);
  }
  return r.valor.id;
}

export function codigoDoLink(link: string): string {
  const codigo = link.split("/").at(-1);
  if (codigo === undefined) {
    throw new Error("link sem código");
  }
  return codigo;
}

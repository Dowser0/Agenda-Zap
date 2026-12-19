import type { Carteiro, MensagemWhatsApp } from "./tipos.js";

export interface ConfigWhatsApp {
  /** ID do número na WhatsApp Cloud API (Meta). */
  idDoNumero: string;
  token: string;
  versaoApi?: string;
  /** Para testes: substitui o fetch de verdade. */
  buscar?: typeof fetch;
}

/**
 * Envia mensagens pela WhatsApp Cloud API usando modelos (templates)
 * aprovados pela Meta. Cada tipo de mensagem vira o modelo
 * "agenda_<tipo>" (hífen vira sublinhado); a lista está em
 * MODELOS-WHATSAPP.md.
 */
export class CarteiroWhatsApp implements Carteiro {
  constructor(private readonly config: ConfigWhatsApp) {}

  async enviar(para: string, mensagem: MensagemWhatsApp): Promise<void> {
    const versao = this.config.versaoApi ?? "v23.0";
    const buscar = this.config.buscar ?? fetch;
    const resposta = await buscar(
      `https://graph.facebook.com/${versao}/${encodeURIComponent(this.config.idDoNumero)}/messages`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.config.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: para.replace(/^\+/, ""),
          type: "template",
          template: {
            name: `agenda_${mensagem.tipo.replaceAll("-", "_")}`,
            language: { code: "pt_BR" },
            components: [
              {
                type: "body",
                parameters: mensagem.parametros.map((text) => ({
                  type: "text",
                  text,
                })),
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!resposta.ok) {
      throw new Error(
        `WhatsApp recusou a mensagem: HTTP ${String(resposta.status)}`,
      );
    }
  }
}

/** Para desenvolvimento: só mostra as mensagens no terminal. */
export class CarteiroDeTerminal implements Carteiro {
  enviar(para: string, mensagem: MensagemWhatsApp): Promise<void> {
    console.log(`[WhatsApp para ${para}] ${mensagem.texto}`);
    return Promise.resolve();
  }
}

/** Conta acontecimentos por chave (ex.: endereço IP) numa janela de tempo. */
export class LimiteDeTaxa {
  private readonly registros = new Map<string, number[]>();

  constructor(
    private readonly maximo: number,
    private readonly janelaMs: number,
    private readonly agora: () => number = Date.now,
  ) {}

  /** true se a chave já chegou ao máximo dentro da janela. */
  estourou(chave: string): boolean {
    return this.recentes(chave).length >= this.maximo;
  }

  registrar(chave: string): void {
    const lista = this.recentes(chave);
    lista.push(this.agora());
    this.registros.set(chave, lista);
  }

  private recentes(chave: string): number[] {
    const limite = this.agora() - this.janelaMs;
    const lista = (this.registros.get(chave) ?? []).filter((t) => t > limite);
    if (lista.length === 0) {
      this.registros.delete(chave);
    } else {
      this.registros.set(chave, lista);
    }
    return lista;
  }
}

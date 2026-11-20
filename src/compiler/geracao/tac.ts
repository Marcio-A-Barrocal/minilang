// Etapa 4 — GERAÇÃO DE CÓDIGO INTERMEDIÁRIO: traduz a árvore já aprovada em
// código de três endereços (uma operação por instrução), com temporários
// (t1, t2, ...) e rótulos (L1, L2, ...) nos desvios.
// Só roda depois das três fases de análise: o código gerado pressupõe um
// programa sem erro léxico, sintático ou semântico.
import type { Comando, Expr, Programa } from '../sintatico/ast';
import type { Tipo } from '../types';

/** Endereço: constante (10, 35.5, verdadeiro), variável do programa ou temporário. */
export type Endereco = string;

export type Instrucao =
  | { op: 'bin'; destino: Endereco; esq: Endereco; operador: string; dir: Endereco }
  | { op: 'un'; destino: Endereco; operador: 'nao'; a: Endereco }
  | { op: 'copia'; destino: Endereco; a: Endereco }
  | { op: 'rotulo'; nome: string }
  | { op: 'goto'; rotulo: string }
  | { op: 'desvio'; condicao: Endereco; seFalso: boolean; rotulo: string }
  | { op: 'leia'; destino: Endereco }
  | { op: 'escreva'; a: Endereco };

export interface ResultadoGeracao {
  codigo: Instrucao[];
  /** Tipo de cada endereço: variáveis (da declaração) e temporários (calculado aqui). */
  tipos: Map<Endereco, Tipo>;
}

/** Um endereço e o tipo do valor que ele guarda. */
interface Valor { endereco: Endereco; tipo: Tipo }

const RELACIONAL: ReadonlySet<string> = new Set(['<', '>', '==']);

/** Valor que a MiniLang dá a uma variável antes da primeira atribuição. */
const INICIAL: Record<Tipo, string> = { inteiro: '0', real: '0.0', logico: 'falso' };

class Gerador {
  readonly codigo: Instrucao[] = [];
  readonly tipos = new Map<Endereco, Tipo>();
  /** Pilha de escopos: nome escrito pelo técnico -> endereço no código gerado. */
  private readonly escopos: Map<string, Endereco>[] = [new Map()];
  private temporarios = 0;
  private rotulos = 0;
  private renomeados = 0;

  private novoTemp(tipo: Tipo): Endereco {
    const t = `t${++this.temporarios}`;
    this.tipos.set(t, tipo);
    return t;
  }

  private novoRotulo(): string {
    return `L${++this.rotulos}`;
  }

  private emitir(i: Instrucao): void {
    this.codigo.push(i);
  }

  /** Declara no escopo corrente. Se o nome já existe em um escopo de fora
   *  (sombreamento, que a MiniLang permite), ganha um sufixo: dois blocos com
   *  a mesma variável não podem virar o mesmo endereço. O '_' não pertence ao
   *  alfabeto da linguagem, então o sufixo nunca colide com um nome do técnico. */
  private declarar(nome: string, tipo: Tipo): Endereco {
    const endereco = this.buscar(nome) ? `${nome}_${++this.renomeados}` : nome;
    this.escopos[this.escopos.length - 1].set(nome, endereco);
    this.tipos.set(endereco, tipo);
    return endereco;
  }

  /** Procura do escopo mais interno para o mais externo, como a tabela de símbolos. */
  private buscar(nome: string): Endereco | undefined {
    for (let i = this.escopos.length - 1; i >= 0; i--) {
      const e = this.escopos[i].get(nome);
      if (e) return e;
    }
    return undefined;
  }

  private bloco(cmds: Comando[]): void {
    this.escopos.push(new Map());
    cmds.forEach((c) => this.comando(c));
    this.escopos.pop();
  }

  comando(c: Comando): void {
    switch (c.no) {
      case 'Declaracao': {
        // A declaração não reserva espaço: ela vira a inicialização. Dentro de
        // um laço isso zera a variável a cada volta, como manda a linguagem.
        const destino = this.declarar(c.nome, c.tipoVar);
        this.emitir({ op: 'copia', destino, a: INICIAL[c.tipoVar] });
        break;
      }
      case 'Atribuicao': {
        const v = this.expr(c.valor);
        this.emitir({ op: 'copia', destino: this.buscar(c.nome) ?? c.nome, a: v.endereco });
        break;
      }
      case 'Leitura':
        this.emitir({ op: 'leia', destino: this.buscar(c.nome) ?? c.nome });
        break;
      case 'Escrita': {
        const v = this.expr(c.valor);
        this.emitir({ op: 'escreva', a: v.endereco });
        break;
      }
      case 'Condicional': {
        const cond = this.expr(c.cond);
        const senao = this.novoRotulo();
        this.emitir({ op: 'desvio', condicao: cond.endereco, seFalso: true, rotulo: senao });
        this.bloco(c.entao);
        if (!c.senao) {
          this.emitir({ op: 'rotulo', nome: senao });
          break;
        }
        const fim = this.novoRotulo();
        this.emitir({ op: 'goto', rotulo: fim });        // pula o bloco do senao
        this.emitir({ op: 'rotulo', nome: senao });
        this.bloco(c.senao);
        this.emitir({ op: 'rotulo', nome: fim });
        break;
      }
      case 'Laco': {
        const inicio = this.novoRotulo();
        const fim = this.novoRotulo();
        this.emitir({ op: 'rotulo', nome: inicio });     // a condição é testada a cada volta
        const cond = this.expr(c.cond);
        this.emitir({ op: 'desvio', condicao: cond.endereco, seFalso: true, rotulo: fim });
        this.bloco(c.corpo);
        this.emitir({ op: 'goto', rotulo: inicio });
        this.emitir({ op: 'rotulo', nome: fim });
        break;
      }
    }
  }

  /** Gera o código da expressão e devolve o endereço onde o resultado ficou. */
  private expr(e: Expr): Valor {
    switch (e.no) {
      case 'Literal':
        return { endereco: e.texto, tipo: e.tipoLit };   // a constante é o próprio endereço
      case 'Var': {
        const endereco = this.buscar(e.nome) ?? e.nome;
        return { endereco, tipo: this.tipos.get(endereco) ?? 'inteiro' };
      }
      case 'Unario': {
        const a = this.expr(e.operando);
        const t = this.novoTemp('logico');
        this.emitir({ op: 'un', destino: t, operador: 'nao', a: a.endereco });
        return { endereco: t, tipo: 'logico' };
      }
      case 'Binario': {
        if (e.op === 'e' || e.op === 'ou') return this.curtoCircuito(e.op, e.esq, e.dir);
        const esq = this.expr(e.esq);
        const dir = this.expr(e.dir);
        const tipo: Tipo = RELACIONAL.has(e.op)
          ? 'logico'
          : esq.tipo === 'real' || dir.tipo === 'real' ? 'real' : 'inteiro';
        const t = this.novoTemp(tipo);
        this.emitir({ op: 'bin', destino: t, esq: esq.endereco, operador: e.op, dir: dir.endereco });
        return { endereco: t, tipo };
      }
    }
  }

  /** `e` e `ou` viram desvio: o lado direito só é avaliado quando pode mudar a
   *  resposta (curto-circuito, como no interpretador da Etapa 3). */
  private curtoCircuito(op: 'e' | 'ou', esq: Expr, dir: Expr): Valor {
    const a = this.expr(esq);
    const t = this.novoTemp('logico');
    const fim = this.novoRotulo();
    this.emitir({ op: 'copia', destino: t, a: a.endereco });
    this.emitir({ op: 'desvio', condicao: t, seFalso: op === 'e', rotulo: fim });
    const b = this.expr(dir);
    this.emitir({ op: 'copia', destino: t, a: b.endereco });
    this.emitir({ op: 'rotulo', nome: fim });
    return { endereco: t, tipo: 'logico' };
  }
}

export function gerarCodigo(prog: Programa): ResultadoGeracao {
  const g = new Gerador();
  prog.comandos.forEach((c) => g.comando(c));
  return { codigo: g.codigo, tipos: g.tipos };
}

export function formatarInstrucao(i: Instrucao): string {
  switch (i.op) {
    case 'bin': return `${i.destino} = ${i.esq} ${i.operador} ${i.dir}`;
    case 'un': return `${i.destino} = ${i.operador} ${i.a}`;
    case 'copia': return `${i.destino} = ${i.a}`;
    case 'rotulo': return `${i.nome}:`;
    case 'goto': return `goto ${i.rotulo}`;
    case 'desvio': return `${i.seFalso ? 'ifFalse' : 'if'} ${i.condicao} goto ${i.rotulo}`;
    case 'leia': return `leia ${i.destino}`;
    case 'escreva': return `escreva ${i.a}`;
  }
}

/** Uma instrução por linha; os rótulos ficam na margem. */
export function codigoEmTexto(codigo: readonly Instrucao[]): string {
  return codigo
    .map((i) => (i.op === 'rotulo' ? formatarInstrucao(i) : `  ${formatarInstrucao(i)}`))
    .join('\n');
}

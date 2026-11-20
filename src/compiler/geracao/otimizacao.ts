// Etapa 4 — OTIMIZAÇÃO do código de três endereços. Três transformações
// locais, repetidas em alternância até o código parar de mudar (ponto fixo),
// porque cada uma abre oportunidade para as outras:
//   1. dobramento de constantes: a conta entre constantes é feita aqui, uma
//      vez, em vez de no equipamento, a cada execução;
//   2. propagação de cópias: o temporário escrito uma vez e lido uma única
//      vez, pela cópia logo seguinte, desaparece;
//   3. eliminação de atribuição morta: o valor sobrescrito antes de ser lido
//      não precisa ser calculado.
import type { Endereco, Instrucao } from './tac';

const TEMPORARIO = /^t[0-9]+$/;
const CONSTANTE = /^(-?[0-9]+(\.[0-9]+)?|verdadeiro|falso)$/;

const ehTemporario = (x: Endereco) => TEMPORARIO.test(x);
const ehConstante = (x: Endereco) => CONSTANTE.test(x);
const ehLogica = (x: Endereco) => x === 'verdadeiro' || x === 'falso';

/** Endereços que a instrução LÊ. */
function lidos(i: Instrucao): readonly Endereco[] {
  switch (i.op) {
    case 'bin': return [i.esq, i.dir];
    case 'un': case 'copia': case 'escreva': return [i.a];
    case 'desvio': return [i.condicao];
    default: return [];
  }
}

/** Endereço que a instrução ESCREVE, se escrever algum. */
function escrito(i: Instrucao): Endereco | null {
  return i.op === 'bin' || i.op === 'un' || i.op === 'copia' || i.op === 'leia' ? i.destino : null;
}

/** Instrução que pode parar a execução com erro: nunca é descartada, mesmo
 *  que o resultado não seja usado (dividir por zero é um erro que o
 *  equipamento precisa ver). */
const podeFalhar = (i: Instrucao): boolean =>
  i.op === 'bin' && i.operador === '/' && !(ehConstante(i.dir) && Number(i.dir) !== 0);

export interface ResultadoOtimizacao {
  codigo: Instrucao[];
  /** Contas entre constantes resolvidas em tempo de compilação. */
  dobradas: number;
  /** Temporários eliminados. */
  copiasRemovidas: number;
  /** Atribuições mortas removidas. */
  mortasRemovidas: number;
}

/** Constante no formato da linguagem: o real mantém a parte decimal. */
function constante(v: number, real: boolean): string {
  return real && Number.isInteger(v) ? v.toFixed(1) : String(v);
}

/** Resolve a operação entre duas constantes, com as mesmas regras do interpretador. */
function calcular(esq: string, operador: string, dir: string): string | null {
  const logico = (b: boolean) => (b ? 'verdadeiro' : 'falso');
  if (ehLogica(esq) || ehLogica(dir)) {
    return operador === '==' ? logico(esq === dir) : null;
  }
  const a = Number(esq);
  const b = Number(dir);
  const real = esq.includes('.') || dir.includes('.');
  switch (operador) {
    case '+': return constante(a + b, real);
    case '-': return constante(a - b, real);
    case '*': return constante(a * b, real);
    case '/': return b === 0 ? null : constante(real ? a / b : Math.trunc(a / b), real);
    case '<': return logico(a < b);
    case '>': return logico(a > b);
    case '==': return logico(a === b);
    default: return null;
  }
}

/** 1. Troca a instrução cujos operandos são todos constantes por uma cópia do resultado. */
function dobrarConstantes(codigo: Instrucao[]): number {
  let feitas = 0;
  codigo.forEach((i, k) => {
    if (i.op === 'bin' && ehConstante(i.esq) && ehConstante(i.dir)) {
      const v = calcular(i.esq, i.operador, i.dir);
      if (v === null) return;                     // divisão por zero fica para a execução
      codigo[k] = { op: 'copia', destino: i.destino, a: v };
      feitas++;
    } else if (i.op === 'un' && ehLogica(i.a)) {
      codigo[k] = { op: 'copia', destino: i.destino, a: i.a === 'verdadeiro' ? 'falso' : 'verdadeiro' };
      feitas++;
    }
  });
  return feitas;
}

/** 2. Junta `t = a op b` com a cópia seguinte `x = t`, quando t não é lido em
 *  nenhum outro lugar: as duas instruções viram `x = a op b`. */
function propagarCopias(codigo: Instrucao[]): number {
  const leituras = new Map<Endereco, number>();
  const escritas = new Map<Endereco, number>();
  for (const i of codigo) {
    for (const x of lidos(i)) leituras.set(x, (leituras.get(x) ?? 0) + 1);
    const d = escrito(i);
    if (d) escritas.set(d, (escritas.get(d) ?? 0) + 1);
  }

  let removidas = 0;
  for (let k = 0; k < codigo.length - 1; k++) {
    const def = codigo[k];
    const prox = codigo[k + 1];
    if (def.op !== 'bin' && def.op !== 'un' && def.op !== 'copia') continue;
    const t = def.destino;
    // Só um temporário escrito uma vez e lido uma única vez pode desaparecer.
    // As duas instruções são vizinhas, então nenhum rótulo entra no meio e
    // nenhum desvio pode cair entre elas.
    if (!ehTemporario(t) || escritas.get(t) !== 1 || leituras.get(t) !== 1) continue;
    if (prox.op !== 'copia' || prox.a !== t) continue;
    codigo[k] = { ...def, destino: prox.destino };
    codigo.splice(k + 1, 1);
    removidas++;
  }
  return removidas;
}

/** 3. Remove a atribuição cujo valor é sobrescrito antes de ser lido. A
 *  varredura para em qualquer rótulo ou desvio: fora do trecho em linha reta,
 *  outro caminho poderia ler o valor. */
function removerAtribuicoesMortas(codigo: Instrucao[]): number {
  let removidas = 0;
  for (let k = 0; k < codigo.length; k++) {
    const i = codigo[k];
    if (i.op === 'leia') continue;                // consome um valor da entrada
    const x = escrito(i);
    if (x === null || podeFalhar(i)) continue;
    for (let j = k + 1; j < codigo.length; j++) {
      const p = codigo[j];
      if (p.op === 'rotulo' || p.op === 'goto' || p.op === 'desvio') break;
      if (lidos(p).includes(x)) break;            // o valor é usado: a atribuição é viva
      if (escrito(p) === x) {                     // sobrescrito sem ter sido lido
        codigo.splice(k, 1);
        removidas++;
        k--;
        break;
      }
    }
  }
  return removidas;
}

export function otimizar(original: readonly Instrucao[]): ResultadoOtimizacao {
  const codigo = original.map((i) => ({ ...i }) as Instrucao);
  const total = { dobradas: 0, copiasRemovidas: 0, mortasRemovidas: 0 };
  for (;;) {
    const dobradas = dobrarConstantes(codigo);
    const copiasRemovidas = propagarCopias(codigo);
    const mortasRemovidas = removerAtribuicoesMortas(codigo);
    total.dobradas += dobradas;
    total.copiasRemovidas += copiasRemovidas;
    total.mortasRemovidas += mortasRemovidas;
    if (dobradas + copiasRemovidas + mortasRemovidas === 0) return { codigo, ...total };
  }
}

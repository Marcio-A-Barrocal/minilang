// Etapa 4 — MÁQUINA DE TRÊS ENDEREÇOS: executa o código gerado, instrução por
// instrução, seguindo os desvios. Não faz parte do compilador: serve de
// evidência de que o código gerado faz o mesmo que o interpretador da Etapa 3
// e de que a otimização não muda a saída, só o número de instruções.
import { formatarValor } from '../execucao/interpretador';
import type { Tipo } from '../types';
import type { Endereco, Instrucao } from './tac';

const LIMITE_PASSOS = 100_000;

export interface ResultadoMaquina {
  saida: string[];
  /** null quando a execução terminou normalmente. */
  erro: string | null;
  /** Instruções executadas (rótulos não contam: eles não são executados). */
  passos: number;
}

class ErroMaquina extends Error {}

const ehLogica = (x: Endereco) => x === 'verdadeiro' || x === 'falso';
const ehConstante = (x: Endereco) => /^-?[0-9]/.test(x) || ehLogica(x);

export function executarCodigo(
  codigo: readonly Instrucao[],
  tipos: ReadonlyMap<Endereco, Tipo>,
  entrada = '',
): ResultadoMaquina {
  const rotulos = new Map<string, number>();
  codigo.forEach((i, k) => {
    if (i.op === 'rotulo') rotulos.set(i.nome, k);
  });

  const fila = entrada.split(/\s+/).filter(Boolean);
  const valores = new Map<Endereco, number | boolean>();
  const saida: string[] = [];
  let passos = 0;

  const tipoDe = (x: Endereco): Tipo =>
    ehLogica(x) ? 'logico'
      : ehConstante(x) ? (x.includes('.') ? 'real' : 'inteiro')
      : tipos.get(x) ?? 'inteiro';

  const ler = (x: Endereco): number | boolean => {
    if (ehLogica(x)) return x === 'verdadeiro';
    if (ehConstante(x)) return Number(x);
    const v = valores.get(x);
    if (v === undefined) return tipoDe(x) === 'logico' ? false : 0;  // valor inicial
    return v;
  };

  const numero = (x: Endereco): number => Number(ler(x));

  const lerEntrada = (nome: Endereco): number | boolean => {
    const texto = fila.shift();
    const tipo = tipoDe(nome);
    if (texto === undefined) throw new ErroMaquina(`leia ${nome}: faltou um valor na entrada.`);
    if (tipo === 'logico') {
      if (texto !== 'verdadeiro' && texto !== 'falso') {
        throw new ErroMaquina(`leia ${nome}: '${texto}' não é logico.`);
      }
      return texto === 'verdadeiro';
    }
    const ok = tipo === 'inteiro' ? /^-?[0-9]+$/.test(texto) : /^-?[0-9]+(\.[0-9]+)?$/.test(texto);
    if (!ok) throw new ErroMaquina(`leia ${nome}: '${texto}' não é um valor ${tipo}.`);
    return Number(texto);
  };

  function binario(i: Instrucao & { op: 'bin' }): number | boolean {
    const a = numero(i.esq);
    const b = numero(i.dir);
    switch (i.operador) {
      case '<': return a < b;
      case '>': return a > b;
      case '==': return ler(i.esq) === ler(i.dir);
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '/': {
        if (b === 0) throw new ErroMaquina('divisão por zero.');
        // O tipo do destino, anotado pelo gerador, decide a divisão.
        return tipoDe(i.destino) === 'inteiro' ? Math.trunc(a / b) : a / b;
      }
      default: throw new ErroMaquina(`operador '${i.operador}' desconhecido.`);
    }
  }

  try {
    for (let pc = 0; pc < codigo.length; pc++) {
      const i = codigo[pc];
      if (i.op === 'rotulo') continue;
      if (++passos > LIMITE_PASSOS) {
        throw new ErroMaquina(`limite de ${LIMITE_PASSOS} instruções excedido (laço infinito?).`);
      }
      switch (i.op) {
        case 'bin': valores.set(i.destino, binario(i)); break;
        case 'un': valores.set(i.destino, !ler(i.a)); break;
        case 'copia': valores.set(i.destino, ler(i.a)); break;
        case 'leia': valores.set(i.destino, lerEntrada(i.destino)); break;
        case 'escreva': saida.push(formatarValor({ tipo: tipoDe(i.a), v: ler(i.a) })); break;
        case 'goto': pc = rotulos.get(i.rotulo)!; break;
        case 'desvio':
          if (Boolean(ler(i.condicao)) !== i.seFalso) pc = rotulos.get(i.rotulo)!;
          break;
      }
    }
    return { saida, erro: null, passos };
  } catch (e) {
    if (e instanceof ErroMaquina) return { saida, erro: e.message, passos };
    throw e;
  }
}

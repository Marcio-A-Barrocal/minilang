// Teste diferencial da Etapa 4: para cada programa, compara a saída do
// interpretador da Etapa 3, a do código de três endereços e a do código
// otimizado. As três têm de ser iguais.
// Uso: npm run diferencial
import { compilar } from '../src/compiler';
import { gerarCodigo } from '../src/compiler/geracao/tac';
import { otimizar } from '../src/compiler/geracao/otimizacao';
import { executarCodigo } from '../src/compiler/geracao/maquina';

type Saida = { saida: string[]; erro: string | null };
const chave = (x: Saida) => JSON.stringify([x.saida, x.erro !== null]);

/** Roda o programa das três formas; devolve null quando as três concordam. */
function comparar(fonte: string, entrada: string): string | null {
  const r = compilar(fonte, entrada);
  if (!r.aprovado || !r.ast) return null;            // só programas aceitos
  const { codigo, tipos } = gerarCodigo(r.ast);
  const o = otimizar(codigo);
  const interpretador = chave(r.execucao!);
  const gerado = chave(executarCodigo(codigo, tipos, entrada));
  const otimizado = chave(executarCodigo(o.codigo, tipos, entrada));
  if (interpretador === gerado && gerado === otimizado) return null;
  return `${fonte}\n  interpretador=${interpretador}\n  gerado=${gerado}\n  otimizado=${otimizado}`;
}

// ---------- 1. Programas escolhidos à mão ----------

const CASOS: Array<[string, string]> = [
  ['escreva ( 7 / 2 ) ; escreva ( 7 / 2.0 ) ;', ''],
  ['escreva ( 1 < 2 ) ; escreva ( nao verdadeiro ) ;', ''],
  ['escreva ( 2 + 3 * 4 ) ; escreva ( ( 2 + 3 ) * 4 ) ; escreva ( 8 - 3 - 2 ) ;', ''],
  ['real r ; r = 2 ; escreva ( r ) ;', ''],
  ['logico b ; b = verdadeiro ou falso ; escreva ( b ) ;', ''],
  ['logico b ; b = falso e verdadeiro ; escreva ( b ) ;', ''],
  ['inteiro a ; leia ( a ) ; logico b ; b = a > 2 ou a < 0 ; escreva ( b ) ;', '5'],
  ['inteiro a ; leia ( a ) ; logico b ; b = nao ( a > 2 e a < 10 ) ; escreva ( b ) ;', '5'],
  ['inteiro i ; i = 0 ; inteiro s ; s = 0 ; enquanto ( i < 5 ) { i = i + 1 ; s = s + i ; } escreva ( s ) ;', ''],
  ['inteiro i ; i = 0 ; enquanto ( i < 3 ) { inteiro j ; j = 0 ; enquanto ( j < 3 ) { j = j + 1 ; escreva ( i * 10 + j ) ; } i = i + 1 ; }', ''],
  ['inteiro a ; leia ( a ) ; se ( a > 10 ) { se ( a > 20 ) { escreva ( 2 ) ; } senao { escreva ( 1 ) ; } } senao { escreva ( 0 ) ; }', '25'],
  ['inteiro a ; leia ( a ) ; se ( a > 10 ) { se ( a > 20 ) { escreva ( 2 ) ; } senao { escreva ( 1 ) ; } } senao { escreva ( 0 ) ; }', '15'],
  ['inteiro a ; leia ( a ) ; se ( a > 10 ) { se ( a > 20 ) { escreva ( 2 ) ; } senao { escreva ( 1 ) ; } } senao { escreva ( 0 ) ; }', '5'],
  ['real t ; leia ( t ) ; logico x ; x = t > 30.0 e t < 80.0 ; escreva ( x ) ;', '95.5'],
  ['real t ; leia ( t ) ; logico x ; x = t > 30.0 e t < 80.0 ; escreva ( x ) ;', '45.5'],
  ['inteiro a ; inteiro b ; leia ( a ) ; leia ( b ) ; escreva ( a / b ) ;', '7 0'],
  ['inteiro a ; a = 2 ; escreva ( a == 2 ) ; escreva ( a == 3 ) ;', ''],
  ['real x ; x = 10.0 / 4 ; escreva ( x ) ;', ''],
  ['inteiro k ; k = 3 - 5 ; escreva ( k ) ;', ''],
  ['inteiro c ; c = 0 ; enquanto ( c < 2 ) { c = c + 1 ; } escreva ( c * 100 - 50 ) ;', ''],
  ['logico b ; leia ( b ) ; se ( b ) { escreva ( 1 ) ; }', 'verdadeiro'],
  ['logico b ; leia ( b ) ; se ( b ) { escreva ( 1 ) ; }', 'falso'],
  ['inteiro a ; a = 7 ; se ( verdadeiro ) { inteiro a ; a = 1 ; escreva ( a ) ; } escreva ( a ) ;', ''],
  ['inteiro i ; i = 0 ; enquanto ( i < 3 ) { inteiro s ; s = s + 1 ; escreva ( s ) ; i = i + 1 ; }', ''],
  ['real x ; x = 2.5 ; se ( verdadeiro ) { inteiro x ; x = 3 ; escreva ( x ) ; } escreva ( x ) ;', ''],
  ['inteiro a ; escreva ( a ) ; logico b ; escreva ( b ) ; real r ; escreva ( r ) ;', ''],
  ['inteiro n ; leia ( n ) ; enquanto ( n > 0 ) { se ( n == 3 ) { escreva ( 3 ) ; } senao { escreva ( n ) ; } n = n - 1 ; }', '5'],
  ['inteiro a ; a = 2 ; inteiro b ; b = 0 ; se ( a > 1 ) { b = 1 ; } senao { b = 2 ; } escreva ( b ) ;', ''],
  ['inteiro a ; a = 1 ; a = 2 ; a = 3 ; escreva ( a ) ;', ''],
  ['inteiro a ; leia ( a ) ; inteiro b ; b = 10 / a ; escreva ( b ) ;', '0'],
  ['logico c ; c = verdadeiro e verdadeiro e falso ; escreva ( c ) ;', ''],
  ['logico c ; c = falso ou falso ou verdadeiro ; escreva ( c ) ;', ''],
  ['inteiro i ; i = 0 ; enquanto ( i < 2 ) { inteiro j ; j = 0 ; enquanto ( j < 2 ) { inteiro k ; k = i + j ; escreva ( k ) ; j = j + 1 ; } i = i + 1 ; }', ''],
  ['inteiro a ; leia ( a ) ; logico b ; b = a > 0 e 10 / a > 2 ; escreva ( b ) ;', '0'],
];

let aprovados = 0;
const divergentes: string[] = [];
for (const [fonte, entrada] of CASOS) {
  const r = compilar(fonte, entrada);
  if (!r.aprovado) { console.log('nao aprovado:', fonte); continue; }
  aprovados++;
  const d = comparar(fonte, entrada);
  if (d) divergentes.push(d);
}
console.log(`à mão: ${aprovados} programas, ${divergentes.length} divergentes.`);

// ---------- 2. Programas gerados ao acaso ----------
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
const int = (n: number) => Math.floor(rnd() * n);

const nums = ['0', '1', '2', '3', '7', '10', '2.0', '3.5', '0.5'];

function expArit(vars: string[], prof = 0): string {
  if (prof > 2 || rnd() < 0.35) return rnd() < 0.5 && vars.length ? pick(vars) : pick(nums);
  const op = pick(['+', '-', '*', '/']);
  return `( ${expArit(vars, prof + 1)} ${op} ${expArit(vars, prof + 1)} )`;
}
function expLog(vars: string[], prof = 0): string {
  if (prof > 1 || rnd() < 0.5) return `( ${expArit(vars, 1)} ${pick(['<', '>', '=='])} ${expArit(vars, 1)} )`;
  const op = pick(['e', 'ou']);
  if (rnd() < 0.2) return `( nao ${expLog(vars, prof + 1)} )`;
  return `( ${expLog(vars, prof + 1)} ${op} ${expLog(vars, prof + 1)} )`;
}

function comandos(vars: string[], prof: number, n: number): string {
  const linhas: string[] = [];
  for (let k = 0; k < n; k++) {
    const escolha = int(prof < 2 ? 6 : 4);
    if (escolha === 0) {
      const nome = `v${vars.length}${prof}`;
      const tipo = pick(['inteiro', 'real']);
      linhas.push(`${tipo} ${nome} ;`);
      vars = [...vars, nome];
    } else if (escolha === 1 && vars.length) {
      linhas.push(`${pick(vars)} = ${expArit(vars)} ;`);
    } else if (escolha === 2 || escolha === 3) {
      linhas.push(`escreva ( ${rnd() < 0.5 ? expArit(vars) : expLog(vars)} ) ;`);
    } else if (escolha === 4) {
      linhas.push(`se ( ${expLog(vars)} ) {`, comandos(vars, prof + 1, 1 + int(2)), `}`);
      if (rnd() < 0.5) linhas.push(`senao {`, comandos(vars, prof + 1, 1 + int(2)), `}`);
    } else {
      const c = `c${prof}${vars.length}`;
      linhas.push(
        `inteiro ${c} ;`, `${c} = 0 ;`,
        `enquanto ( ${c} < ${1 + int(4)} ) {`,
        comandos([...vars, c], prof + 1, 1 + int(2)),
        `${c} = ${c} + 1 ;`, `}`,
      );
      vars = [...vars, c];
    }
  }
  return linhas.join('\n');
}

let sorteados = 0;
for (let n = 0; n < 4000; n++) {
  const corpo = comandos(['a', 'b'], 0, 1 + int(4));
  const fonte = `inteiro a ;\nreal b ;\na = 4 ;\nb = 2.5 ;\n${corpo}`;
  if (!compilar(fonte, '').aprovado) continue;       // muitos sorteios têm erro de tipo
  sorteados++;
  const d = comparar(fonte, '');
  if (d) divergentes.push(d);
}
console.log(`ao acaso: ${sorteados} programas aceitos de 4000 sorteados.`);
console.log(`\ntotal: ${aprovados + sorteados} programas, ${divergentes.length} divergentes.`);
divergentes.slice(0, 3).forEach((d) => console.log('\n=== DIVERGIU ===\n' + d));

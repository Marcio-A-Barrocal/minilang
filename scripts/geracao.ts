// Gera docs/geracao.md: código de três endereços REAL de cada exemplo aceito,
// antes e depois da otimização, com a saída das duas versões.
// Uso: npm run geracao
import { compilar, EXEMPLOS } from '../src/compiler';
import { codigoEmTexto, gerarCodigo } from '../src/compiler/geracao/tac';
import { otimizar } from '../src/compiler/geracao/otimizacao';
import { executarCodigo } from '../src/compiler/geracao/maquina';

const conta = (c: readonly { op: string }[]) => c.filter((i) => i.op !== 'rotulo').length;
const out: string[] = ['# Código gerado pelo compilador', ''];

for (const ex of EXEMPLOS.filter((e) => e.grupo === 'aceita')) {
  const r = compilar(ex.codigo, ex.entrada ?? '');
  if (!r.aprovado || !r.ast) continue;
  const { codigo, tipos } = gerarCodigo(r.ast);
  const o = otimizar(codigo);
  const antes = executarCodigo(codigo, tipos, ex.entrada ?? '');
  const depois = executarCodigo(o.codigo, tipos, ex.entrada ?? '');

  out.push(`## ${ex.titulo} (${ex.id})`, '', '```', ex.codigo.trimEnd(), '```', '');
  out.push(`Entrada: \`${ex.entrada ?? '(nenhuma)'}\``, '');
  out.push('Código de três endereços:', '', '```', codigoEmTexto(codigo), '```', '');
  out.push('Depois da otimização:', '', '```', codigoEmTexto(o.codigo), '```', '');
  out.push(
    `| | instruções | executadas | saída |`,
    `|---|---|---|---|`,
    `| antes | ${conta(codigo)} | ${antes.passos} | ${antes.saida.join(' ') || '(vazia)'} |`,
    `| depois | ${conta(o.codigo)} | ${depois.passos} | ${depois.saida.join(' ') || '(vazia)'} |`,
    `| interpretador (Etapa 3) | — | — | ${r.execucao?.saida.join(' ') || '(vazia)'} |`,
    '',
  );
  out.push(
    `Constantes dobradas: ${o.dobradas}. Temporários eliminados: ${o.copiasRemovidas}. ` +
    `Atribuições mortas removidas: ${o.mortasRemovidas}. ` +
    `Erro: antes ${antes.erro ?? 'nenhum'}, depois ${depois.erro ?? 'nenhum'}.`,
    '',
  );
}
console.log(out.join('\n'));

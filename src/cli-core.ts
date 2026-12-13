import { lerBoleto, type ResultadoBoleto } from './boleto.js';
import { ErroBoleto } from './util.js';

export interface SaidaCli {
  /** 0 = boleto válido, 1 = boleto inválido, 2 = uso incorreto. */
  codigo: number;
  saida: string;
}

export const AJUDA = `boleto-br - lê e valida boletos brasileiros

Uso:
  boleto-br "<linha digitável ou código de barras>" [opções]

Opções:
  --referencia AAAA-MM-DD  Data usada para resolver o ciclo do fator de vencimento (padrão: hoje)
  --json                   Imprime o resultado em JSON
  -h, --help               Mostra esta ajuda

Códigos de saída: 0 = válido, 1 = inválido, 2 = uso incorreto.
`;

function formatarReais(valor: number): string {
  const [inteiro = '0', centavos = '00'] = valor.toFixed(2).split('.');
  return `R$ ${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${centavos}`;
}

function formatarDataBR(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

function linha(rotulo: string, valor: string): string {
  return `  ${(rotulo + ':').padEnd(18)}${valor}`;
}

export function resumir(boleto: ResultadoBoleto): string {
  const linhas: string[] = [];
  const situacao = boleto.valido ? 'VÁLIDO' : 'INVÁLIDO';
  const formato =
    boleto.formato === 'linha-digitavel' ? 'linha digitável' : boleto.formato === 'codigo-de-barras' ? 'código de barras' : null;

  if (boleto.tipo === 'desconhecido') {
    linhas.push(`Entrada não reconhecida como boleto - ${situacao}`);
  } else {
    const tipo = boleto.tipo === 'bancario' ? 'Boleto bancário' : 'Boleto de arrecadação (convênio)';
    linhas.push(`${tipo}${formato ? ` (${formato})` : ''} - ${situacao}`);
  }

  if (boleto.tipo === 'bancario') {
    linhas.push(linha('Banco', `${boleto.banco.codigo}${boleto.banco.nome ? ` - ${boleto.banco.nome}` : ''}`));
    linhas.push(linha('Moeda', boleto.moeda === '9' ? '9 (real)' : boleto.moeda));
    linhas.push(linha('Valor', boleto.valorCentavos === 0 ? 'não informado no boleto' : formatarReais(boleto.valor)));
    linhas.push(
      linha(
        'Vencimento',
        boleto.vencimentoISO
          ? `${formatarDataBR(boleto.vencimentoISO)} (fator ${boleto.fatorVencimento})`
          : 'sem vencimento (fator 0000)',
      ),
    );
  } else if (boleto.tipo === 'arrecadacao') {
    linhas.push(
      linha('Segmento', `${boleto.segmento.codigo}${boleto.segmento.descricao ? ` - ${boleto.segmento.descricao}` : ''}`),
    );
    linhas.push(
      linha(
        'Valor',
        boleto.valor !== null ? formatarReais(boleto.valor) : `valor de referência (identificador ${boleto.identificadorValor})`,
      ),
    );
    linhas.push(linha('Empresa/órgão', boleto.codigoEmpresa));
  }

  if (boleto.linhaDigitavelFormatada) linhas.push(linha('Linha digitável', boleto.linhaDigitavelFormatada));
  if (boleto.codigoBarras) linhas.push(linha('Código de barras', boleto.codigoBarras));

  if (boleto.erros.length > 0) {
    linhas.push('', 'Problemas encontrados:');
    for (const erro of boleto.erros) linhas.push(`  - ${erro}`);
  }
  return linhas.join('\n') + '\n';
}

/** Executa a linha de comando sem acessar `process`, para facilitar os testes. */
export function executarCli(args: string[]): SaidaCli {
  let json = false;
  let referencia: string | undefined;
  const partes: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === '-h' || arg === '--help') return { codigo: 0, saida: AJUDA };
    if (arg === '--json') {
      json = true;
    } else if (arg === '--referencia') {
      referencia = args[++i];
      if (!referencia) return { codigo: 2, saida: 'erro: --referencia exige uma data (AAAA-MM-DD).\n' };
    } else if (arg.startsWith('--referencia=')) {
      referencia = arg.slice('--referencia='.length);
    } else if (arg.startsWith('--')) {
      return { codigo: 2, saida: `erro: opção desconhecida: ${arg}\n\n${AJUDA}` };
    } else {
      partes.push(arg);
    }
  }

  // Permite colar a linha sem aspas: os pedaços separados por espaço são unidos.
  const entrada = partes.join(' ').trim();
  if (!entrada) return { codigo: 2, saida: AJUDA };

  let boleto: ResultadoBoleto;
  try {
    boleto = lerBoleto(entrada, referencia ? { dataReferencia: referencia } : {});
  } catch (erro) {
    if (erro instanceof ErroBoleto) return { codigo: 2, saida: `erro: ${erro.message}\n` };
    throw erro;
  }

  const saida = json ? JSON.stringify(boleto, null, 2) + '\n' : resumir(boleto);
  return { codigo: boleto.valido ? 0 : 1, saida };
}

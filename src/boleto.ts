import {
  codigoArrecadacaoParaLinha,
  ehValorEfetivo,
  errosBlocosLinhaArrecadacao,
  errosCodigoArrecadacao,
  linhaArrecadacaoParaCodigo,
  moduloDoIdentificador,
  SEGMENTOS,
} from './arrecadacao.js';
import {
  codigoBancarioParaLinha,
  errosCamposLinhaBancaria,
  errosCodigoBancario,
  linhaBancariaParaCodigo,
} from './bancario.js';
import { nomeBanco } from './bancos.js';
import { dataISO, fatorParaData, normalizarData, type DataEntrada } from './fator.js';
import { caracteresInvalidos, ErroBoleto, limpar } from './util.js';

export type TipoBoleto = 'bancario' | 'arrecadacao';
export type FormatoBoleto = 'linha-digitavel' | 'codigo-de-barras';

export interface OpcoesLeitura {
  /**
   * Data usada para decidir o ciclo do fator de vencimento (boleto bancário):
   * vence a data mais próxima dela. Padrão: hoje.
   */
  dataReferencia?: DataEntrada;
}

interface ResultadoBase {
  /** `true` quando a estrutura e todos os dígitos verificadores conferem. */
  valido: boolean;
  /** Problemas encontrados, em português. Vazio quando `valido` é `true`. */
  erros: string[];
  /** Formato reconhecido na entrada. */
  formato: FormatoBoleto | null;
  /** Código de barras (44 dígitos) ou `null` se a entrada não tem estrutura de boleto. */
  codigoBarras: string | null;
  /** Linha digitável só com dígitos (47 ou 48) ou `null`. */
  linhaDigitavel: string | null;
  /** Linha digitável com pontos e espaços, pronta para exibir. */
  linhaDigitavelFormatada: string | null;
}

export interface BoletoBancario extends ResultadoBase {
  tipo: 'bancario';
  banco: { codigo: string; nome: string | null };
  /** Código da moeda (`'9'` = real). */
  moeda: string;
  /** Valor em reais (0 quando o boleto não traz valor). */
  valor: number;
  valorCentavos: number;
  /** Fator de vencimento (0 = sem vencimento). */
  fatorVencimento: number;
  /** Vencimento à meia-noite UTC, ou `null` quando o fator é 0. */
  vencimento: Date | null;
  /** Vencimento como `'AAAA-MM-DD'`, ou `null` quando o fator é 0. */
  vencimentoISO: string | null;
  /** Posições 20 a 44 do código de barras (uso de cada banco). */
  campoLivre: string;
}

export interface BoletoArrecadacao extends ResultadoBase {
  tipo: 'arrecadacao';
  segmento: { codigo: number; descricao: string | null };
  /** Identificador de valor (posição 3): 6, 7, 8 ou 9. */
  identificadorValor: number;
  /** Módulo usado nos DVs (10 ou 11), ou `null` se o identificador for inválido. */
  modulo: 10 | 11 | null;
  /** `true` para identificador 6 ou 8 (valor efetivo em reais). */
  valorEfetivo: boolean;
  /** Valor em reais quando efetivo; `null` quando é valor de referência. */
  valor: number | null;
  valorCentavos: number | null;
  /** Empresa/órgão: 4 dígitos (posições 16-19) ou 8 dígitos de CNPJ no segmento 6. */
  codigoEmpresa: string;
}

export interface BoletoDesconhecido extends ResultadoBase {
  tipo: 'desconhecido';
  valido: false;
}

export type ResultadoBoleto = BoletoBancario | BoletoArrecadacao | BoletoDesconhecido;

interface Estrutura {
  tipo: TipoBoleto;
  formato: FormatoBoleto;
  digitos: string;
}

function estruturar(digitos: string): Estrutura | null {
  if (digitos.length === 47) return { tipo: 'bancario', formato: 'linha-digitavel', digitos };
  if (digitos.length === 48 && digitos[0] === '8') {
    return { tipo: 'arrecadacao', formato: 'linha-digitavel', digitos };
  }
  if (digitos.length === 44) {
    return { tipo: digitos[0] === '8' ? 'arrecadacao' : 'bancario', formato: 'codigo-de-barras', digitos };
  }
  return null;
}

function analisar(entrada: string): Estrutura | null {
  if (caracteresInvalidos(entrada).length > 0) return null;
  return estruturar(limpar(entrada));
}

/**
 * Identifica o tipo do boleto pela quantidade de dígitos e pelo primeiro dígito.
 * Não confere dígitos verificadores.
 *
 * @returns `'bancario'`, `'arrecadacao'` ou `null`.
 */
export function identificarTipo(entrada: string): TipoBoleto | null {
  return analisar(entrada)?.tipo ?? null;
}

/** Identifica se a entrada é uma linha digitável ou um código de barras. */
export function identificarFormato(entrada: string): FormatoBoleto | null {
  return analisar(entrada)?.formato ?? null;
}

function exigirEstrutura(entrada: string): Estrutura {
  const invalidos = caracteresInvalidos(entrada);
  if (invalidos.length > 0) {
    throw new ErroBoleto(`Caracteres inválidos: ${invalidos.map((c) => `"${c}"`).join(', ')}.`);
  }
  const digitos = limpar(entrada);
  const estrutura = estruturar(digitos);
  if (!estrutura) throw new ErroBoleto(mensagemTamanho(digitos));
  return estrutura;
}

function mensagemTamanho(digitos: string): string {
  if (digitos.length === 0) return 'Entrada vazia: informe a linha digitável ou o código de barras.';
  if (digitos.length === 48) return 'Linha digitável de 48 dígitos (arrecadação) deve começar com 8.';
  return `Quantidade de dígitos inválida: ${digitos.length} (esperado 44, 47 ou 48).`;
}

/**
 * Converte uma linha digitável (47 ou 48 dígitos) em código de barras (44 dígitos).
 * Apenas reorganiza os dígitos; use `lerBoleto` para validar.
 *
 * @throws {ErroBoleto} se a entrada não for uma linha digitável.
 */
export function linhaDigitavelParaCodigoBarras(linha: string): string {
  const { tipo, formato, digitos } = exigirEstrutura(linha);
  if (formato !== 'linha-digitavel') {
    throw new ErroBoleto('A entrada já é um código de barras (44 dígitos), não uma linha digitável.');
  }
  return tipo === 'bancario' ? linhaBancariaParaCodigo(digitos) : linhaArrecadacaoParaCodigo(digitos);
}

/**
 * Converte um código de barras (44 dígitos) em linha digitável (47 ou 48 dígitos),
 * calculando os dígitos verificadores de cada campo/bloco.
 *
 * @throws {ErroBoleto} se a entrada não for um código de barras ou, na arrecadação,
 * se o identificador de valor (posição 3) não for 6, 7, 8 ou 9.
 */
export function codigoBarrasParaLinhaDigitavel(codigo: string): string {
  const { tipo, formato, digitos } = exigirEstrutura(codigo);
  if (formato !== 'codigo-de-barras') {
    throw new ErroBoleto('A entrada já é uma linha digitável, não um código de barras (44 dígitos).');
  }
  if (tipo === 'bancario') return codigoBancarioParaLinha(digitos);
  const linha = codigoArrecadacaoParaLinha(digitos);
  if (linha === null) {
    throw new ErroBoleto(
      `Identificador de valor inválido: ${digitos[2]} (esperado 6, 7, 8 ou 9); não é possível calcular os DVs.`,
    );
  }
  return linha;
}

function formatarLinha(linha: string): string {
  if (linha.length === 47) {
    return [
      `${linha.slice(0, 5)}.${linha.slice(5, 10)}`,
      `${linha.slice(10, 15)}.${linha.slice(15, 21)}`,
      `${linha.slice(21, 26)}.${linha.slice(26, 32)}`,
      linha.slice(32, 33),
      linha.slice(33, 47),
    ].join(' ');
  }
  const blocos: string[] = [];
  for (let i = 0; i < 4; i++) {
    blocos.push(`${linha.slice(i * 12, i * 12 + 11)}-${linha.slice(i * 12 + 11, i * 12 + 12)}`);
  }
  return blocos.join(' ');
}

/**
 * Formata a linha digitável para exibição. Aceita linha digitável ou código de
 * barras (que é convertido antes). Não confere os dígitos verificadores.
 *
 * - Bancário: `00190.00009 01234.567890 12345.678901 2 34560000010000`
 * - Arrecadação: `83620000001-1 23450000000-0 00000000000-0 00000000000-0`
 *
 * @throws {ErroBoleto} se a entrada não tiver estrutura de boleto.
 */
export function formatar(entrada: string): string {
  const { formato, digitos } = exigirEstrutura(entrada);
  const linha = formato === 'linha-digitavel' ? digitos : codigoBarrasParaLinhaDigitavel(digitos);
  return formatarLinha(linha);
}

function desconhecido(erros: string[], formato: FormatoBoleto | null = null): BoletoDesconhecido {
  return {
    tipo: 'desconhecido',
    valido: false,
    erros,
    formato,
    codigoBarras: null,
    linhaDigitavel: null,
    linhaDigitavelFormatada: null,
  };
}

function lerBancario(estrutura: Estrutura, opcoes: OpcoesLeitura): BoletoBancario {
  const erros: string[] = [];
  let codigo: string;
  let linha: string;
  if (estrutura.formato === 'linha-digitavel') {
    linha = estrutura.digitos;
    codigo = linhaBancariaParaCodigo(linha);
    erros.push(...errosCamposLinhaBancaria(linha));
  } else {
    codigo = estrutura.digitos;
    linha = codigoBancarioParaLinha(codigo);
  }
  erros.push(...errosCodigoBancario(codigo));

  const codigoBanco = codigo.slice(0, 3);
  // Carta-Circular BCB 2.926/2000: posição 4 = código da moeda (9 - real). O código 988
  // ("Situação 2" da Convenção da Cobrança FEBRABAN) usa outro leiaute e não é conferido aqui.
  if (codigo[3] !== '9' && codigoBanco !== '988') {
    erros.push(`Código de moeda inválido: ${codigo[3]} (esperado 9 = real).`);
  }
  const fatorVencimento = Number(codigo.slice(5, 9));
  const valorCentavos = Number(codigo.slice(9, 19));
  const vencimento = fatorParaData(fatorVencimento, opcoes);

  return {
    tipo: 'bancario',
    valido: erros.length === 0,
    erros,
    formato: estrutura.formato,
    codigoBarras: codigo,
    linhaDigitavel: linha,
    linhaDigitavelFormatada: formatarLinha(linha),
    banco: { codigo: codigoBanco, nome: nomeBanco(codigoBanco) },
    moeda: codigo.slice(3, 4),
    valor: valorCentavos / 100,
    valorCentavos,
    fatorVencimento,
    vencimento,
    vencimentoISO: vencimento ? dataISO(vencimento) : null,
    campoLivre: codigo.slice(19, 44),
  };
}

function lerArrecadacao(estrutura: Estrutura): BoletoArrecadacao {
  const erros: string[] = [];
  let codigo: string;
  let linha: string | null;
  const identificadorValor = Number(estrutura.digitos[2]);
  const modulo = moduloDoIdentificador(identificadorValor);

  if (estrutura.formato === 'linha-digitavel') {
    linha = estrutura.digitos;
    codigo = linhaArrecadacaoParaCodigo(linha);
  } else {
    codigo = estrutura.digitos;
    linha = codigoArrecadacaoParaLinha(codigo);
  }
  erros.push(...errosCodigoArrecadacao(codigo));
  if (estrutura.formato === 'linha-digitavel' && modulo !== null) {
    // Erros de bloco vêm antes do DV geral, na ordem em que aparecem na linha.
    erros.unshift(...errosBlocosLinhaArrecadacao(estrutura.digitos, modulo));
  }

  const segmento = Number(codigo[1]);
  const valorEfetivo = ehValorEfetivo(identificadorValor);
  const valorCentavos = valorEfetivo ? Number(codigo.slice(4, 15)) : null;

  return {
    tipo: 'arrecadacao',
    valido: erros.length === 0,
    erros,
    formato: estrutura.formato,
    codigoBarras: codigo,
    linhaDigitavel: linha,
    linhaDigitavelFormatada: linha ? formatarLinha(linha) : null,
    segmento: { codigo: segmento, descricao: SEGMENTOS[segmento] ?? null },
    identificadorValor,
    modulo,
    valorEfetivo,
    valor: valorCentavos === null ? null : valorCentavos / 100,
    valorCentavos,
    codigoEmpresa: segmento === 6 ? codigo.slice(15, 23) : codigo.slice(15, 19),
  };
}

/**
 * Lê, valida e extrai os dados de um boleto a partir da linha digitável
 * (47 ou 48 dígitos) ou do código de barras (44 dígitos). Pontos, espaços e
 * hífens são ignorados. Nunca lança erro por boleto inválido: confira `valido`
 * e `erros`. (Lança apenas se `dataReferencia` for uma data inválida.)
 *
 * @example
 * const boleto = lerBoleto('00190.00009 01234.567890 12345.678901 2 34560000010000');
 * if (boleto.valido && boleto.tipo === 'bancario') console.log(boleto.valor, boleto.vencimentoISO);
 */
export function lerBoleto(entrada: string, opcoes: OpcoesLeitura = {}): ResultadoBoleto {
  if (opcoes.dataReferencia !== undefined) normalizarData(opcoes.dataReferencia);

  const texto = typeof entrada === 'string' ? entrada : '';
  const invalidos = caracteresInvalidos(texto);
  if (invalidos.length > 0) {
    return desconhecido([`Caracteres inválidos: ${invalidos.map((c) => `"${c}"`).join(', ')}.`]);
  }
  const digitos = limpar(texto);
  const estrutura = estruturar(digitos);
  if (!estrutura) return desconhecido([mensagemTamanho(digitos)]);

  return estrutura.tipo === 'bancario' ? lerBancario(estrutura, opcoes) : lerArrecadacao(estrutura);
}

/** Atalho: `true` se a linha digitável ou o código de barras for válido. */
export function validarBoleto(entrada: string): boolean {
  return lerBoleto(entrada).valido;
}

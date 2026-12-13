/**
 * Boleto de arrecadação/convênio (contas de consumo e tributos, padrão FEBRABAN).
 *
 * Código de barras (44 posições):
 *   01 produto (8) | 02 segmento | 03 identificador de valor | 04 DV geral
 *   05-15 valor (centavos) | 16-19 empresa/órgão (ou 16-23 CNPJ no segmento 6)
 *   restante: campo livre da empresa/órgão
 *
 * Linha digitável (48 posições): 4 blocos de 11 dígitos do código de barras,
 * cada um seguido de seu DV. O identificador de valor define o módulo:
 * 6 ou 7 -> módulo 10; 8 ou 9 -> módulo 11.
 */
import { modulo10, modulo11Arrecadacao } from './modulos.js';

/** Segmentos definidos pela FEBRABAN (posição 2 do código de barras). */
export const SEGMENTOS: Readonly<Record<number, string>> = Object.freeze({
  1: 'Prefeituras',
  2: 'Saneamento',
  3: 'Energia elétrica e gás',
  4: 'Telecomunicações',
  5: 'Órgãos governamentais',
  6: 'Carnês e assemelhados ou demais',
  7: 'Multas de trânsito',
  9: 'Uso exclusivo do banco',
});

export type ModuloArrecadacao = 10 | 11;

/** Módulo usado pelo identificador de valor (6/7 -> 10; 8/9 -> 11; outros -> `null`). */
export function moduloDoIdentificador(identificador: number): ModuloArrecadacao | null {
  if (identificador === 6 || identificador === 7) return 10;
  if (identificador === 8 || identificador === 9) return 11;
  return null;
}

/** Identificadores 6 e 8 trazem valor efetivo em reais; 7 e 9, valor de referência. */
export function ehValorEfetivo(identificador: number): boolean {
  return identificador === 6 || identificador === 8;
}

function calcularDv(numero: string, modulo: ModuloArrecadacao): number {
  return modulo === 10 ? modulo10(numero) : modulo11Arrecadacao(numero);
}

/** Linha digitável (48 dígitos) -> código de barras (44 dígitos). Não confere os DVs. */
export function linhaArrecadacaoParaCodigo(linha: string): string {
  return linha.slice(0, 11) + linha.slice(12, 23) + linha.slice(24, 35) + linha.slice(36, 47);
}

/**
 * Código de barras (44 dígitos) -> linha digitável (48 dígitos).
 * Exige identificador de valor 6, 7, 8 ou 9 (que define o módulo dos DVs).
 */
export function codigoArrecadacaoParaLinha(codigo: string): string | null {
  const modulo = moduloDoIdentificador(Number(codigo[2]));
  if (modulo === null) return null;
  let linha = '';
  for (let i = 0; i < 4; i++) {
    const bloco = codigo.slice(i * 11, i * 11 + 11);
    linha += bloco + calcularDv(bloco, modulo);
  }
  return linha;
}

/** DV geral esperado (posição 4 ignorada) no módulo indicado. */
export function dvGeralArrecadacao(codigo: string, modulo: ModuloArrecadacao): number {
  return calcularDv(codigo.slice(0, 3) + codigo.slice(4, 44), modulo);
}

/** Confere os DVs dos 4 blocos da linha digitável. */
export function errosBlocosLinhaArrecadacao(linha: string, modulo: ModuloArrecadacao): string[] {
  const erros: string[] = [];
  for (let i = 0; i < 4; i++) {
    const inicio = i * 12;
    const esperado = calcularDv(linha.slice(inicio, inicio + 11), modulo);
    const encontrado = Number(linha[inicio + 11]);
    if (esperado !== encontrado) {
      erros.push(
        `Dígito verificador do bloco ${i + 1} inválido: esperado ${esperado}, encontrado ${encontrado}.`,
      );
    }
  }
  return erros;
}

/** Confere segmento, identificador de valor e DV geral do código de barras. */
export function errosCodigoArrecadacao(codigo: string): string[] {
  const erros: string[] = [];
  const segmento = Number(codigo[1]);
  if (!(segmento in SEGMENTOS)) {
    erros.push(`Segmento inválido: ${segmento} (esperado 1 a 7 ou 9).`);
  }
  const identificador = Number(codigo[2]);
  const modulo = moduloDoIdentificador(identificador);
  if (modulo === null) {
    erros.push(`Identificador de valor inválido: ${identificador} (esperado 6, 7, 8 ou 9).`);
    return erros;
  }
  const esperado = dvGeralArrecadacao(codigo, modulo);
  const encontrado = Number(codigo[3]);
  if (esperado !== encontrado) {
    erros.push(`Dígito verificador geral inválido: esperado ${esperado}, encontrado ${encontrado}.`);
  }
  return erros;
}

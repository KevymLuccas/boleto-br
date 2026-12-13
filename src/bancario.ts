/**
 * Boleto bancário (boleto de cobrança, padrão FEBRABAN).
 *
 * Código de barras (44 posições):
 *   01-03 banco | 04 moeda | 05 DV geral | 06-09 fator de vencimento
 *   10-19 valor (centavos) | 20-44 campo livre (definido por cada banco)
 *
 * Linha digitável (47 posições):
 *   campo 1: banco + moeda + campo livre 20-24 + DV (módulo 10)
 *   campo 2: campo livre 25-34 + DV (módulo 10)
 *   campo 3: campo livre 35-44 + DV (módulo 10)
 *   campo 4: DV geral do código de barras (módulo 11)
 *   campo 5: fator de vencimento + valor
 */
import { modulo10, modulo11Bancario } from './modulos.js';

/** Linha digitável (47 dígitos) -> código de barras (44 dígitos). Não confere os DVs. */
export function linhaBancariaParaCodigo(linha: string): string {
  return (
    linha.slice(0, 4) + // banco + moeda
    linha.slice(32, 33) + // DV geral
    linha.slice(33, 47) + // fator + valor
    linha.slice(4, 9) + // campo livre 20-24
    linha.slice(10, 20) + // campo livre 25-34
    linha.slice(21, 31) // campo livre 35-44
  );
}

/** Código de barras (44 dígitos) -> linha digitável (47 dígitos), calculando os DVs dos campos. */
export function codigoBancarioParaLinha(codigo: string): string {
  const campo1 = codigo.slice(0, 4) + codigo.slice(19, 24);
  const campo2 = codigo.slice(24, 34);
  const campo3 = codigo.slice(34, 44);
  return (
    campo1 + modulo10(campo1) +
    campo2 + modulo10(campo2) +
    campo3 + modulo10(campo3) +
    codigo.slice(4, 5) +
    codigo.slice(5, 19)
  );
}

/** DV geral esperado para um código de barras bancário (posição 5 ignorada). */
export function dvGeralBancario(codigo: string): number {
  return modulo11Bancario(codigo.slice(0, 4) + codigo.slice(5, 44));
}

/** Confere os três DVs (módulo 10) dos campos da linha digitável. */
export function errosCamposLinhaBancaria(linha: string): string[] {
  const erros: string[] = [];
  const campos: Array<[number, number]> = [
    [0, 9],
    [10, 20],
    [21, 31],
  ];
  campos.forEach(([inicio, fim], indice) => {
    const esperado = modulo10(linha.slice(inicio, fim));
    const encontrado = Number(linha[fim]);
    if (esperado !== encontrado) {
      erros.push(
        `Dígito verificador do campo ${indice + 1} inválido: esperado ${esperado}, encontrado ${encontrado}.`,
      );
    }
  });
  return erros;
}

/** Confere o DV geral (módulo 11) do código de barras bancário. */
export function errosCodigoBancario(codigo: string): string[] {
  const esperado = dvGeralBancario(codigo);
  const encontrado = Number(codigo[4]);
  return esperado === encontrado
    ? []
    : [`Dígito verificador geral inválido: esperado ${esperado}, encontrado ${encontrado}.`];
}

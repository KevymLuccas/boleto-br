/**
 * Cálculo dos dígitos verificadores (DAC) usados nos boletos.
 *
 * - Módulo 10: pesos 2, 1, 2, 1... da direita para a esquerda, somando os
 *   algarismos de cada produto. DV = 10 - (soma % 10); resto 0 gera DV 0.
 * - Módulo 11: pesos 2 a 9 (reiniciando em 2) da direita para a esquerda.
 *   A regra para os restos especiais muda entre boleto bancário e arrecadação.
 */

function exigirDigitos(numero: string): void {
  if (typeof numero !== 'string' || !/^\d+$/.test(numero)) {
    throw new TypeError('O cálculo do dígito verificador exige uma sequência só de dígitos.');
  }
}

/** Módulo 10 (campos da linha digitável e arrecadação com identificador 6 ou 7). */
export function modulo10(numero: string): number {
  exigirDigitos(numero);
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    const produto = Number(numero[i]) * peso;
    // Soma dos algarismos do produto (ex.: 16 -> 1 + 6).
    soma += produto > 9 ? produto - 9 : produto;
    peso = peso === 2 ? 1 : 2;
  }
  const resto = soma % 10;
  return resto === 0 ? 0 : 10 - resto;
}

function somaModulo11(numero: string): number {
  exigirDigitos(numero);
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    soma += Number(numero[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  return soma;
}

/**
 * Módulo 11 do DV geral do boleto bancário (posição 5 do código de barras).
 * DV = 11 - (soma % 11); quando o resultado é 0, 10 ou 11, o DV é 1.
 */
export function modulo11Bancario(numero: string): number {
  const dv = 11 - (somaModulo11(numero) % 11);
  return dv === 0 || dv === 10 || dv === 11 ? 1 : dv;
}

/**
 * Módulo 11 da arrecadação (identificador de valor 8 ou 9).
 * Resto 0 ou 1 gera DV 0; resto 10 gera DV 1; nos demais casos DV = 11 - resto.
 */
export function modulo11Arrecadacao(numero: string): number {
  const resto = somaModulo11(numero) % 11;
  if (resto === 0 || resto === 1) return 0;
  if (resto === 10) return 1;
  return 11 - resto;
}

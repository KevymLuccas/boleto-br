import { describe, expect, it } from 'vitest';
import { modulo10, modulo11Arrecadacao, modulo11Bancario } from '../src/index.js';
import {
  criarAleatorio,
  digitos,
  dvModulo10,
  dvModulo11Arrecadacao,
  dvModulo11Bancario,
  inteiro,
} from './gerador.js';

/**
 * Exemplos oficiais:
 * - FEBRABAN, "Layout Padrão de Arrecadação/Recebimento com Utilização do Código de Barras", versão 08:
 *   https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20-%20C%C3%B3digo%20de%20Barras%20-%20Vers%C3%A3o%208%20-%2011_05_2026.pdf
 * - Bradesco, "Layout da Cobrança" (cálculo dos DACs dos campos da linha digitável):
 *   https://banco.bradesco/assets/pessoajuridica/pdf/4008-524-0121-layout-cobranca-versao-portugues.pdf
 */
describe('módulo 10', () => {
  it('reproduz o exemplo da FEBRABAN (01230067896 -> 3)', () => {
    expect(modulo10('01230067896')).toBe(3);
  });

  it('reproduz o DV geral do exemplo de código de barras da FEBRABAN (soma 139 -> 1)', () => {
    // 822 + 40 posições restantes, sem o DV (posição 4).
    expect(modulo10('822' + '0000215048200974123220154098290108605940')).toBe(1);
  });

  it.each([
    ['237900310', 2],
    ['4003177200', 3],
    ['2800952790', 5],
  ])('reproduz o DAC do campo %s do exemplo do manual Bradesco (-> %i)', (campo, dv) => {
    expect(modulo10(campo)).toBe(dv);
  });

  it('retorna 0 quando a soma é múltipla de 10', () => {
    expect(modulo10('0000000000')).toBe(0);
    expect(modulo10('19')).toBe(0); // 1*1 + 9*2=18 -> 1+8 => 1+9 = 10
  });

  it('confere com a implementação independente em 500 sequências aleatórias', () => {
    const aleatorio = criarAleatorio(10);
    for (let i = 0; i < 500; i++) {
      const n = digitos(aleatorio, inteiro(aleatorio, 1, 43));
      expect(modulo10(n)).toBe(dvModulo10(n));
    }
  });
});

describe('módulo 11', () => {
  it('reproduz o exemplo da FEBRABAN para arrecadação (01230067896 -> 0, resto 0)', () => {
    expect(modulo11Arrecadacao('01230067896')).toBe(0);
  });

  it('reproduz o DV geral do exemplo de código de barras da FEBRABAN (soma 705, resto 1 -> 0)', () => {
    expect(modulo11Arrecadacao('822' + '0000215048200974123220154098290108605940')).toBe(0);
  });

  it('reproduz o DV geral do exemplo do manual Santander (soma 696 -> 8)', () => {
    // https://cms.santander.com.br/sites/WPS/documentos/arq-cobranca-barras-port-jul22/25-05-06_134319_codigo-de+barras-santander-abril-2025-v36-ptbr.pdf
    expect(modulo11Bancario('0339' + '2046' + '0000027371' + '9' + '0282033' + '5666124578002' + '0' + '101')).toBe(8);
  });

  it('bancário: resultados 0, 10 e 11 viram 1', () => {
    // soma % 11 == 0 -> 11 -> 1 ; soma % 11 == 1 -> 10 -> 1
    expect(modulo11Bancario('0')).toBe(1); // soma 0
    expect(modulo11Bancario('00000000000000000000000000000000000000000')).toBe(1);
    // '6' -> 6*2 = 12, resto 1 -> 10 -> 1
    expect(modulo11Bancario('6')).toBe(1);
    // '1' -> 2, resto 2 -> 9
    expect(modulo11Bancario('1')).toBe(9);
  });

  it('arrecadação: restos 0 e 1 viram 0; resto 10 vira 1', () => {
    expect(modulo11Arrecadacao('0')).toBe(0); // resto 0
    expect(modulo11Arrecadacao('6')).toBe(0); // 12 -> resto 1
    expect(modulo11Arrecadacao('5')).toBe(1); // 10 -> resto 10
    expect(modulo11Arrecadacao('1')).toBe(9); // 2 -> resto 2
  });

  it('confere com as implementações independentes em 500 sequências aleatórias', () => {
    const aleatorio = criarAleatorio(11);
    for (let i = 0; i < 500; i++) {
      const n = digitos(aleatorio, inteiro(aleatorio, 1, 43));
      expect(modulo11Bancario(n)).toBe(dvModulo11Bancario(n));
      expect(modulo11Arrecadacao(n)).toBe(dvModulo11Arrecadacao(n));
    }
  });

  it('rejeita entradas que não sejam só dígitos', () => {
    expect(() => modulo10('12a4')).toThrow(TypeError);
    expect(() => modulo11Bancario('')).toThrow(TypeError);
    expect(() => modulo11Arrecadacao('1 2')).toThrow(TypeError);
  });
});

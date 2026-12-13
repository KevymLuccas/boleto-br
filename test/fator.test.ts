import { describe, expect, it } from 'vitest';
import { dataParaFator, ErroBoleto, fatorParaData } from '../src/index.js';
import { fatorDe, somarDias } from './gerador.js';

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/**
 * Tabelas de correlação publicadas pelos bancos:
 * - Bradesco, "Layout da Cobrança":
 *   https://banco.bradesco/assets/pessoajuridica/pdf/4008-524-0121-layout-cobranca-versao-portugues.pdf
 * - Santander, "Código de Barras" (abril/2025, v36):
 *   https://cms.santander.com.br/sites/WPS/documentos/arq-cobranca-barras-port-jul22/25-05-06_134319_codigo-de+barras-santander-abril-2025-v36-ptbr.pdf
 */
const PRIMEIRO_CICLO: Array<[string, number]> = [
  ['2000-07-03', 1000], // Bradesco
  ['2000-07-05', 1002], // Bradesco
  ['2000-12-06', 1156], // Santander
  ['2000-12-15', 1165], // Santander
  ['2000-12-30', 1180], // Santander
  ['2002-05-01', 1667], // Bradesco
  ['2010-11-17', 4789], // Bradesco
  ['2025-02-21', 9999], // Bradesco: último dia do primeiro ciclo
];

const SEGUNDO_CICLO: Array<[string, number]> = [
  ['2025-02-22', 1000], // Bradesco e Santander: reinício
  ['2025-02-23', 1001],
  ['2025-02-24', 1002],
];

describe('dataParaFator', () => {
  it.each([...PRIMEIRO_CICLO, ...SEGUNDO_CICLO])('%s -> fator %i (tabelas oficiais)', (data, fator) => {
    expect(dataParaFator(data)).toBe(fator);
  });

  it('aceita DD/MM/AAAA e Date', () => {
    expect(dataParaFator('22/02/2025')).toBe(1000);
    expect(dataParaFator(new Date('2025-02-21'))).toBe(9999); // meia-noite UTC
    expect(dataParaFator(new Date(2025, 1, 23))).toBe(1001); // calendário local
  });

  it('o segundo ciclo termina em 9999 e reinicia em 1000 depois de 9000 dias', () => {
    const ultimoDoCiclo = somarDias('2025-02-22', 8999);
    expect(dataParaFator(ultimoDoCiclo)).toBe(9999);
    expect(dataParaFator(somarDias(ultimoDoCiclo, 1))).toBe(1000);
  });

  it('rejeita datas anteriores à data-base e datas inválidas', () => {
    expect(() => dataParaFator('1997-10-07')).toThrow(ErroBoleto);
    expect(() => dataParaFator('2025-02-30')).toThrow(ErroBoleto);
    expect(() => dataParaFator('ontem')).toThrow(ErroBoleto);
    expect(() => dataParaFator(new Date(Number.NaN))).toThrow(ErroBoleto);
  });

  it('confere com o cálculo independente dia a dia entre 2000 e 2040', () => {
    for (let dias = 0; dias < 40 * 366; dias += 7) {
      const data = somarDias('2000-07-03', dias);
      expect(dataParaFator(data)).toBe(fatorDe(data));
    }
  });
});

describe('fatorParaData', () => {
  it.each(PRIMEIRO_CICLO)('%s <- fator %i com referência no primeiro ciclo', (data, fator) => {
    expect(iso(fatorParaData(fator, { dataReferencia: data }))).toBe(data);
  });

  it.each(SEGUNDO_CICLO)('%s <- fator %i com referência em 2025', (data, fator) => {
    expect(iso(fatorParaData(fator, { dataReferencia: '2025-03-01' }))).toBe(data);
  });

  it('o mesmo fator 1000 vira 03/07/2000 ou 22/02/2025 conforme a referência', () => {
    expect(iso(fatorParaData(1000, { dataReferencia: '2001-01-01' }))).toBe('2000-07-03');
    expect(iso(fatorParaData(1000, { dataReferencia: '2025-01-10' }))).toBe('2025-02-22');
  });

  it('escolhe a data mais próxima: fator 9999 visto em 2026 é 21/02/2025', () => {
    // Candidatos: 21/02/2025 (ciclo 1) e 13/10/2049 (ciclo 2).
    expect(iso(fatorParaData(9999, { dataReferencia: '2026-12-13' }))).toBe('2025-02-21');
  });

  it('escolhe a data mais próxima: fator 5000 visto em 2026 é do novo ciclo', () => {
    const ciclo1 = somarDias('1997-10-07', 5000); // 2011-06-16
    const ciclo2 = somarDias('2025-02-22', 4000); // 2036-01-21
    expect(ciclo1).toBe('2011-06-16');
    expect(iso(fatorParaData(5000, { dataReferencia: '2026-12-13' }))).toBe(ciclo2);
    expect(iso(fatorParaData(5000, { dataReferencia: '2015-01-01' }))).toBe(ciclo1);
  });

  it('a janela é de 4500 dias para cada lado; no empate vence o ciclo mais novo', () => {
    // Fator 3000: um candidato em cada ciclo, separados por 9000 dias.
    const ciclo1 = somarDias('1997-10-07', 3000);
    const ciclo2 = somarDias(ciclo1, 9000);
    const meio = somarDias(ciclo1, 4500);
    expect(iso(fatorParaData(3000, { dataReferencia: meio }))).toBe(ciclo2);
    expect(iso(fatorParaData(3000, { dataReferencia: somarDias(meio, -1) }))).toBe(ciclo1);
  });

  it('resolve também ciclos futuros (depois do segundo reinício)', () => {
    const terceiroCiclo = somarDias('2025-02-22', 9000);
    expect(iso(fatorParaData(1000, { dataReferencia: terceiroCiclo }))).toBe(terceiroCiclo);
  });

  it('fator 0 significa boleto sem vencimento', () => {
    expect(fatorParaData(0)).toBeNull();
  });

  it('fatores 1 a 999 só existem no primeiro ciclo', () => {
    expect(iso(fatorParaData(1, { dataReferencia: '2026-01-01' }))).toBe('1997-10-08');
    expect(iso(fatorParaData(999, { dataReferencia: '2026-01-01' }))).toBe('2000-07-02');
  });

  it('usa hoje como referência por padrão', () => {
    const hoje = new Date();
    const hojeISO = new Date(Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())).toISOString().slice(0, 10);
    const fator = dataParaFator(hojeISO);
    expect(iso(fatorParaData(fator))).toBe(hojeISO);
  });

  it('rejeita fatores fora de 0..9999 e referência inválida', () => {
    expect(() => fatorParaData(-1)).toThrow(ErroBoleto);
    expect(() => fatorParaData(10000)).toThrow(ErroBoleto);
    expect(() => fatorParaData(1.5)).toThrow(ErroBoleto);
    expect(() => fatorParaData(1000, { dataReferencia: '31/02/2025' })).toThrow(ErroBoleto);
  });

  it('ida e volta data -> fator -> data em 5000 datas ao redor da referência', () => {
    const referencia = '2026-06-01';
    for (let delta = -4400; delta <= 4400; delta += 2) {
      const data = somarDias(referencia, delta);
      if (data < '2000-07-03') continue;
      expect(iso(fatorParaData(dataParaFator(data), { dataReferencia: referencia }))).toBe(data);
    }
  });
});

/**
 * Fator de vencimento do boleto bancário (posições 6 a 9 do código de barras).
 *
 * Regra original: número de dias entre a data-base 07/10/1997 e o vencimento.
 * O campo tem 4 dígitos e chegou a 9999 em 21/02/2025. Pela regra da FEBRABAN,
 * a partir de 22/02/2025 o fator volta para 1000 e soma 1 a cada dia.
 *
 * Isso equivale a dizer que cada ciclo depois do primeiro dura 9000 dias
 * (fatores 1000 a 9999): vencimento = 07/10/1997 + fator + 9000 × ciclo.
 * O mesmo fator, portanto, representa datas diferentes em ciclos diferentes,
 * e a biblioteca escolhe a data mais próxima de uma data de referência.
 */
import { ErroBoleto } from './util.js';

const DIA_MS = 86_400_000;
const BASE_MS = Date.UTC(1997, 9, 7);
const DIAS_POR_CICLO = 9000;

/** Data-base do fator de vencimento (fator 0 = sem vencimento). */
export const DATA_BASE_FATOR = '1997-10-07';
/** Primeiro dia do segundo ciclo: o fator volta a 1000 nesta data. */
export const DATA_REINICIO_FATOR = '2025-02-22';

/**
 * Data aceita pela biblioteca: `'AAAA-MM-DD'`, `'DD/MM/AAAA'` ou `Date`.
 *
 * Um `Date` exatamente à meia-noite UTC (como os retornados pela biblioteca ou
 * criados com `new Date('2025-02-22')`) é lido pelo calendário UTC; qualquer
 * outro `Date` (como `new Date(2025, 1, 22)` ou `new Date()`) é lido pelo
 * calendário local.
 */
export type DataEntrada = Date | string;

export interface OpcoesFator {
  /** Data usada para resolver a ambiguidade entre ciclos. Padrão: hoje. */
  dataReferencia?: DataEntrada;
}

function diaUTC(ano: number, mes: number, dia: number): number | null {
  const ms = Date.UTC(ano, mes - 1, dia);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return ms;
}

/** Converte uma data de entrada para milissegundos à meia-noite UTC daquele dia. */
export function normalizarData(data: DataEntrada): number {
  if (data instanceof Date) {
    const ms = data.getTime();
    if (Number.isNaN(ms)) throw new ErroBoleto('Data inválida.');
    if (ms % DIA_MS === 0) return ms;
    return Date.UTC(data.getFullYear(), data.getMonth(), data.getDate());
  }
  if (typeof data === 'string') {
    const texto = data.trim();
    let partes: RegExpMatchArray | null;
    let ms: number | null = null;
    if ((partes = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/))) {
      ms = diaUTC(Number(partes[1]), Number(partes[2]), Number(partes[3]));
    } else if ((partes = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) {
      ms = diaUTC(Number(partes[3]), Number(partes[2]), Number(partes[1]));
    }
    if (ms === null) {
      throw new ErroBoleto(`Data inválida: "${data}" (use AAAA-MM-DD ou DD/MM/AAAA).`);
    }
    return ms;
  }
  throw new ErroBoleto('Data inválida.');
}

/** `Date` à meia-noite UTC -> `'AAAA-MM-DD'`. */
export function dataISO(data: Date): string {
  return data.toISOString().slice(0, 10);
}

/**
 * Converte o fator de vencimento em data (meia-noite UTC).
 *
 * - Fator 0: o boleto não tem vencimento -> `null`.
 * - Fator 1 a 999: só existe no primeiro ciclo (vencimentos até 02/07/2000).
 * - Fator 1000 a 9999: existe em todos os ciclos; vence a data mais próxima de
 *   `dataReferencia` (padrão: hoje). Em caso de empate, vence o ciclo mais novo.
 *
 * @example fatorParaData(1000, { dataReferencia: '2025-03-01' }) // 2025-02-22
 * @example fatorParaData(1000, { dataReferencia: '2001-01-01' }) // 2000-07-03
 */
export function fatorParaData(fator: number, opcoes: OpcoesFator = {}): Date | null {
  if (!Number.isInteger(fator) || fator < 0 || fator > 9999) {
    throw new ErroBoleto(`Fator de vencimento inválido: ${String(fator)} (esperado inteiro de 0 a 9999).`);
  }
  if (fator === 0) return null;
  if (fator < 1000) return new Date(BASE_MS + fator * DIA_MS);

  const referenciaMs = normalizarData(opcoes.dataReferencia ?? new Date());
  const diasReferencia = Math.round((referenciaMs - BASE_MS) / DIA_MS);
  const cicloEstimado = Math.max(0, Math.round((diasReferencia - fator) / DIAS_POR_CICLO));

  let melhorDias = fator;
  let melhorDistancia = Infinity;
  for (let ciclo = Math.max(0, cicloEstimado - 1); ciclo <= cicloEstimado + 1; ciclo++) {
    const dias = fator + ciclo * DIAS_POR_CICLO;
    const distancia = Math.abs(dias - diasReferencia);
    // `<=` faz o ciclo mais novo vencer um empate.
    if (distancia <= melhorDistancia) {
      melhorDistancia = distancia;
      melhorDias = dias;
    }
  }
  return new Date(BASE_MS + melhorDias * DIA_MS);
}

/**
 * Converte uma data de vencimento no fator correspondente.
 * Datas a partir de 22/02/2025 usam o novo ciclo (1000 a 9999).
 *
 * @example dataParaFator('2025-02-21') // 9999
 * @example dataParaFator('2025-02-22') // 1000
 */
export function dataParaFator(data: DataEntrada): number {
  const dias = Math.round((normalizarData(data) - BASE_MS) / DIA_MS);
  if (dias < 1) {
    throw new ErroBoleto('Não existe fator de vencimento para datas anteriores a 08/10/1997.');
  }
  if (dias <= 9999) return dias;
  return ((dias - 1000) % DIAS_POR_CICLO) + 1000;
}

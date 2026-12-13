/**
 * Validação cruzada contra duas bibliotecas independentes e populares do npm,
 * instaladas apenas como devDependencies:
 *
 * - @mrmgomes/boleto-utils            https://www.npmjs.com/package/@mrmgomes/boleto-utils
 * - @brazilian-utils/brazilian-utils  https://www.npmjs.com/package/@brazilian-utils/brazilian-utils
 *
 * Os boletos são gerados por `test/gerador.ts` (fictícios, semente fixa) e lidos
 * pelas três bibliotecas. Toda divergência precisa cair numa das diferenças
 * conhecidas, que são previstas aqui de forma exata e listadas no README:
 *
 * 1. @mrmgomes, DV geral do código de barras bancário: usa a regra do módulo 11
 *    da arrecadação (restos 0 e 1 -> DV 0) em vez da bancária (-> DV 1, Carta-Circular
 *    BCB 2.926/2000). Boletos corretos com resto 0 ou 1 são recusados por ela.
 * 2. @mrmgomes, valor: ao remover zeros à esquerda, descarta o 1º dígito quando o
 *    2º é zero (ex.: R$ 50.049.828,32 vira R$ 49.828,32). Só afeta valores muito altos.
 * 3. brazilian-utils, vencimento: prefere a janela de -3000 a +5500 dias da data de
 *    referência; nós escolhemos o candidato mais próximo (janela de ±4500).
 */
import * as boletoUtils from '@mrmgomes/boleto-utils';
import { getBoletoInfo, isValidBoleto } from '@brazilian-utils/brazilian-utils';
import { afterAll, describe, expect, it } from 'vitest';
import { lerBoleto, type BoletoArrecadacao, type BoletoBancario } from '../src/index.js';
import {
  adulterar,
  criarAleatorio,
  digitos,
  dvModulo11Arrecadacao,
  fatorDe,
  inteiro,
  montarArrecadacao,
  montarBancario,
  somarDias,
} from './gerador.js';

interface ResultadoMrmgomes {
  sucesso: boolean;
  codigoBarras?: string;
  linhaDigitavel?: string;
  vencimento?: string | Date;
  vencimentoComNovoFator2025?: string | Date;
  valor?: number;
}
const mrmgomes = boletoUtils as unknown as { validarBoleto(codigo: string): ResultadoMrmgomes };

const REFERENCIA = '2026-06-01';
const REFERENCIA_DATE = new Date(2026, 5, 1); // brazilian-utils usa o calendário local
const QUANTIDADE = 1200;

interface Contagem {
  concordam: number;
  divergenciaPrevista: number;
  total: number;
}
const nova = (): Contagem => ({ concordam: 0, divergenciaPrevista: 0, total: 0 });
const placar = {
  bancarios: 0,
  arrecadacao: 0,
  validadeMrmgomes: nova(),
  validadeBrUtils: nova(),
  valorMrmgomes: nova(),
  valorBrUtils: nova(),
  vencimentoMrmgomes: nova(),
  vencimentoBrUtils: nova(),
  adulteradosMrmgomes: nova(),
  adulteradosBrUtils: nova(),
};

/** Registra o resultado: ou concorda, ou a divergência era prevista. Nada além disso é aceito. */
function registrar(item: Contagem, concorda: boolean, divergenciaPrevista = false): void {
  item.total++;
  if (divergenciaPrevista) {
    expect(concorda, 'divergência prevista não ocorreu').toBe(false);
    item.divergenciaPrevista++;
  } else {
    expect(concorda).toBe(true);
    item.concordam++;
  }
}

/** Diferença 1: a @mrmgomes recusa códigos de barras bancários cujo resto do módulo 11 é 0 ou 1. */
function mrmgomesErraDvBancario(codigo: string): boolean {
  return dvModulo11Arrecadacao(codigo.slice(0, 4) + codigo.slice(5)) === 0;
}

/** Diferença 2: o 1º dígito do campo de valor é descartado quando o 2º é zero. */
function mrmgomesTruncaValor(campoValor: string): boolean {
  return campoValor[0] !== '0' && campoValor[1] === '0';
}

const isoUTC = (d: string | Date | undefined) => (d === undefined ? undefined : new Date(d).toISOString().slice(0, 10));
const isoLocal = (d: Date | null | undefined) =>
  d == null
    ? null
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const diasEntre = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

afterAll(() => {
  const linha = (rotulo: string, x: Contagem) =>
    `  ${rotulo.padEnd(34)} ${x.concordam}/${x.total} concordam` +
    (x.divergenciaPrevista ? `, ${x.divergenciaPrevista} divergências previstas` : '') +
    ', 0 inesperadas';
  console.log(
    [
      `Validação cruzada (semente fixa, referência ${REFERENCIA}): ` +
        `${placar.bancarios} bancários + ${placar.arrecadacao} de arrecadação, nos dois formatos`,
      linha('validade   @mrmgomes/boleto-utils', placar.validadeMrmgomes),
      linha('validade   @brazilian-utils', placar.validadeBrUtils),
      linha('valor      @mrmgomes/boleto-utils', placar.valorMrmgomes),
      linha('valor      @brazilian-utils', placar.valorBrUtils),
      linha('vencimento @mrmgomes/boleto-utils', placar.vencimentoMrmgomes),
      linha('vencimento @brazilian-utils', placar.vencimentoBrUtils),
      linha('adulterados @mrmgomes (cód. barras)', placar.adulteradosMrmgomes),
      linha('adulterados @brazilian-utils', placar.adulteradosBrUtils),
    ].join('\n'),
  );
});

describe('validação cruzada: boletos bancários', () => {
  const aleatorio = criarAleatorio(1997_10_07);
  // Vencimentos dentro da janela de ±4500 dias da referência: cobre os dois ciclos
  // do fator (antes e depois de 22/02/2025).
  const casos = Array.from({ length: QUANTIDADE }, () => {
    const vencimento = somarDias(REFERENCIA, inteiro(aleatorio, -4499, 4499));
    const dados = {
      banco: String(inteiro(aleatorio, 1, 799)).padStart(3, '0'),
      fator: fatorDe(vencimento),
      valorCentavos: inteiro(aleatorio, 1, 9_999_999_999),
      campoLivre: digitos(aleatorio, 25),
    };
    return { vencimento, dados, gerado: montarBancario(dados) };
  });

  it(`concorda com as duas bibliotecas em ${QUANTIDADE} boletos bancários (linha e código de barras)`, () => {
    let ciclo1 = 0;
    let ciclo2 = 0;
    for (const { vencimento, gerado } of casos) {
      placar.bancarios++;
      if (vencimento < '2025-02-22') ciclo1++;
      else ciclo2++;
      for (const entrada of [gerado.linhaDigitavel, gerado.codigoBarras]) {
        const nosso = lerBoleto(entrada, { dataReferencia: REFERENCIA }) as BoletoBancario;
        expect(nosso.valido).toBe(true);
        expect(nosso.vencimentoISO).toBe(vencimento);

        // @mrmgomes/boleto-utils
        const m = mrmgomes.validarBoleto(entrada);
        const erraDv = entrada.length === 44 && mrmgomesErraDvBancario(entrada);
        registrar(placar.validadeMrmgomes, m.sucesso === nosso.valido, erraDv);
        if (m.sucesso) {
          expect(m.codigoBarras).toBe(nosso.codigoBarras);
          expect(m.linhaDigitavel).toBe(nosso.linhaDigitavel);
          const campoValor = gerado.codigoBarras.slice(9, 19);
          registrar(
            placar.valorMrmgomes,
            Math.round((m.valor ?? -1) * 100) === nosso.valorCentavos,
            mrmgomesTruncaValor(campoValor),
          );
          // A @mrmgomes devolve os dois candidatos (ciclo antigo e novo fator de 2025);
          // o nosso deve ser exatamente o candidato do ciclo correspondente.
          const candidato = vencimento < '2025-02-22' ? m.vencimento : m.vencimentoComNovoFator2025;
          registrar(placar.vencimentoMrmgomes, isoUTC(candidato) === nosso.vencimentoISO);
        }

        // @brazilian-utils/brazilian-utils
        registrar(placar.validadeBrUtils, isValidBoleto(entrada) === nosso.valido);
        const info = getBoletoInfo(entrada, { referenceDate: REFERENCIA_DATE });
        expect(info?.bankCode).toBe(nosso.banco.codigo);
        registrar(placar.valorBrUtils, info?.amount === nosso.valorCentavos);
        const delta = diasEntre(REFERENCIA, vencimento);
        // Diferença 3: a 3500+ dias no passado, a brazilian-utils escolhe o ciclo seguinte.
        const foraDaJanela = delta <= -3500;
        registrar(placar.vencimentoBrUtils, isoLocal(info?.expirationDate) === nosso.vencimentoISO, foraDaJanela);
        if (foraDaJanela) expect(isoLocal(info?.expirationDate)).toBe(somarDias(vencimento, 9000));
      }
    }
    expect(ciclo1).toBeGreaterThan(QUANTIDADE / 4);
    expect(ciclo2).toBeGreaterThan(QUANTIDADE / 4);
  });

  it('boletos bancários adulterados: mesmo veredito das outras bibliotecas', () => {
    const sorteio = criarAleatorio(4747);
    for (const { gerado } of casos.slice(0, 500)) {
      // Linha digitável: só a brazilian-utils (a @mrmgomes não confere o DV geral na linha).
      const linha = adulterar(gerado.linhaDigitavel, inteiro(sorteio, 0, 46), inteiro(sorteio, 1, 9));
      registrar(placar.adulteradosBrUtils, isValidBoleto(linha) === lerBoleto(linha).valido);

      // Código de barras: as duas. Posições 1 e 4 (1º dígito e moeda) ficam de fora:
      // a @mrmgomes não confere a moeda e um 8 inicial muda o tipo do boleto.
      let posicao = inteiro(sorteio, 0, 43);
      if (posicao === 0 || posicao === 3) posicao = 4;
      const codigo = adulterar(gerado.codigoBarras, posicao, inteiro(sorteio, 1, 9));
      const nosso = lerBoleto(codigo).valido;
      registrar(placar.adulteradosBrUtils, isValidBoleto(codigo) === nosso);
      // Pela diferença 1, a @mrmgomes aceita DV 0 onde o certo é 1, e vice-versa.
      const dvMrmgomes = dvModulo11Arrecadacao(codigo.slice(0, 4) + codigo.slice(5));
      const vereditoMrmgomes = Number(codigo[4]) === dvMrmgomes;
      registrar(placar.adulteradosMrmgomes, mrmgomes.validarBoleto(codigo).sucesso === nosso, vereditoMrmgomes !== nosso);
      expect(mrmgomes.validarBoleto(codigo).sucesso).toBe(vereditoMrmgomes);
    }
  });
});

describe('validação cruzada: boletos de arrecadação', () => {
  const aleatorio = criarAleatorio(848);
  const segmentos = [1, 2, 3, 4, 5, 6, 7, 9];
  const casos = Array.from({ length: QUANTIDADE }, () => {
    const segmento = segmentos[inteiro(aleatorio, 0, segmentos.length - 1)] ?? 1;
    const empresa = digitos(aleatorio, segmento === 6 ? 8 : 4);
    const dados = {
      segmento,
      identificador: (6 + inteiro(aleatorio, 0, 3)) as 6 | 7 | 8 | 9,
      valorCentavos: inteiro(aleatorio, 1, 99_999_999_999),
      empresa,
      campoLivre: digitos(aleatorio, 29 - empresa.length),
    };
    return { dados, gerado: montarArrecadacao(dados) };
  });

  it(`concorda com as duas bibliotecas em ${QUANTIDADE} boletos de arrecadação (linha e código de barras)`, () => {
    const porIdentificador: Record<number, number> = {};
    for (const { dados, gerado } of casos) {
      placar.arrecadacao++;
      porIdentificador[dados.identificador] = (porIdentificador[dados.identificador] ?? 0) + 1;
      for (const entrada of [gerado.linhaDigitavel, gerado.codigoBarras]) {
        const nosso = lerBoleto(entrada) as BoletoArrecadacao;
        expect(nosso.valido).toBe(true);

        const m = mrmgomes.validarBoleto(entrada);
        registrar(placar.validadeMrmgomes, m.sucesso === nosso.valido);
        expect(m.codigoBarras).toBe(nosso.codigoBarras);
        expect(m.linhaDigitavel).toBe(nosso.linhaDigitavel);
        // A @mrmgomes devolve 0 quando o valor é de referência (identificador 7 ou 9).
        registrar(
          placar.valorMrmgomes,
          Math.round((m.valor ?? -1) * 100) === (nosso.valorCentavos ?? 0),
          nosso.valorEfetivo && mrmgomesTruncaValor(gerado.codigoBarras.slice(4, 15)),
        );

        registrar(placar.validadeBrUtils, isValidBoleto(entrada) === nosso.valido);
        const info = getBoletoInfo(entrada);
        expect(info).toMatchObject({ type: 'arrecadacao', segment: dados.segmento, hasEffectiveValue: nosso.valorEfetivo });
        // A brazilian-utils sempre devolve as posições 5-15; nós só as tratamos como valor quando efetivo.
        registrar(placar.valorBrUtils, (nosso.valorEfetivo ? info?.amount : null) === nosso.valorCentavos);
      }
    }
    for (const id of [6, 7, 8, 9]) expect(porIdentificador[id]).toBeGreaterThan(200);
  });

  it('boletos de arrecadação adulterados: mesmo veredito das outras bibliotecas', () => {
    const sorteio = criarAleatorio(4848);
    for (const { gerado } of casos.slice(0, 500)) {
      const linha = adulterar(gerado.linhaDigitavel, inteiro(sorteio, 1, 47), inteiro(sorteio, 1, 9));
      registrar(placar.adulteradosBrUtils, isValidBoleto(linha) === lerBoleto(linha).valido);

      // Posições 2 e 3 (segmento e identificador) têm regras próprias em cada biblioteca.
      const codigo = adulterar(gerado.codigoBarras, inteiro(sorteio, 3, 43), inteiro(sorteio, 1, 9));
      const nosso = lerBoleto(codigo).valido;
      registrar(placar.adulteradosBrUtils, isValidBoleto(codigo) === nosso);
      registrar(placar.adulteradosMrmgomes, mrmgomes.validarBoleto(codigo).sucesso === nosso);
    }
  });
});

describe('validação cruzada: diferenças documentadas', () => {
  const campoLivre = '1234567890123456789012345';

  it('@mrmgomes recusa código de barras bancário correto com DV geral 1 por resto 0 ou 1', () => {
    let achado = '';
    for (let valor = 1; !achado; valor++) {
      const { codigoBarras } = montarBancario({ fator: 1500, valorCentavos: valor, campoLivre });
      if (mrmgomesErraDvBancario(codigoBarras)) achado = codigoBarras;
    }
    expect(achado[4]).toBe('1');
    expect(lerBoleto(achado).valido).toBe(true);
    expect(isValidBoleto(achado)).toBe(true);
    expect(mrmgomes.validarBoleto(achado).sucesso).toBe(false);
  });

  it('@mrmgomes descarta o 1º dígito do valor quando o 2º é zero', () => {
    const { codigoBarras } = montarBancario({ fator: 1500, valorCentavos: 5_004_982_832, campoLivre: '9'.repeat(25) });
    expect((lerBoleto(codigoBarras) as BoletoBancario).valor).toBe(50_049_828.32);
    expect(getBoletoInfo(codigoBarras)?.amount).toBe(5_004_982_832);
    const m = mrmgomes.validarBoleto(codigoBarras);
    if (m.sucesso) expect(m.valor).toBe(49_828.32);
    else expect(mrmgomesErraDvBancario(codigoBarras)).toBe(true);
  });

  it('@mrmgomes não confere o DV geral (campo 4) na linha digitável bancária', () => {
    const { linhaDigitavel } = montarBancario({ fator: 1500, valorCentavos: 5000, campoLivre });
    const linha = adulterar(linhaDigitavel, 32);
    expect(lerBoleto(linha).valido).toBe(false);
    expect(isValidBoleto(linha)).toBe(false);
    expect(mrmgomes.validarBoleto(linha).sucesso).toBe(true);
  });

  it('@mrmgomes não confere o código da moeda', () => {
    const { codigoBarras } = montarBancario({ moeda: '0', fator: 1500, valorCentavos: 1, campoLivre });
    expect(lerBoleto(codigoBarras).valido).toBe(false);
    expect(isValidBoleto(codigoBarras)).toBe(false);
    expect(mrmgomes.validarBoleto(codigoBarras).sucesso).toBe(!mrmgomesErraDvBancario(codigoBarras));
  });

  it('@mrmgomes trata código que termina com 14 zeros como "cartão de crédito" (regra bancária)', () => {
    const conta = montarArrecadacao({ segmento: 3, identificador: 6, valorCentavos: 8990 }); // campo livre zerado
    expect(conta.codigoBarras.endsWith('0'.repeat(14))).toBe(true);
    expect(lerBoleto(conta.codigoBarras).valido).toBe(true);
    expect(isValidBoleto(conta.codigoBarras)).toBe(true);
    expect(mrmgomes.validarBoleto(conta.codigoBarras).sucesso).toBe(false);
  });

  it('brazilian-utils devolve vencimento nulo para fator 1 a 999; nós usamos o 1º ciclo (1997-2000)', () => {
    const { codigoBarras } = montarBancario({ fator: 999, campoLivre });
    expect((lerBoleto(codigoBarras) as BoletoBancario).vencimentoISO).toBe('2000-07-02');
    expect(getBoletoInfo(codigoBarras)?.expirationDate).toBeNull();
  });

  it('brazilian-utils aceita até 3000 dias no passado antes de pular de ciclo; nós escolhemos o mais próximo', () => {
    const vencimento = somarDias(REFERENCIA, -4000);
    const { codigoBarras } = montarBancario({ fator: fatorDe(vencimento), campoLivre });
    expect((lerBoleto(codigoBarras, { dataReferencia: REFERENCIA }) as BoletoBancario).vencimentoISO).toBe(vencimento);
    expect(isoLocal(getBoletoInfo(codigoBarras, { referenceDate: REFERENCIA_DATE })?.expirationDate)).toBe(
      somarDias(vencimento, 9000),
    );
  });
});

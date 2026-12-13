import { describe, expect, it } from 'vitest';
import {
  codigoBarrasParaLinhaDigitavel,
  ErroBoleto,
  lerBoleto,
  linhaDigitavelParaCodigoBarras,
  SEGMENTOS,
  type BoletoArrecadacao,
  type ResultadoBoleto,
} from '../src/index.js';
import {
  adulterar,
  criarAleatorio,
  digitos,
  dvModulo10,
  dvModulo11Arrecadacao,
  inteiro,
  montarArrecadacao,
} from './gerador.js';

function arrecadacao(resultado: ResultadoBoleto): BoletoArrecadacao {
  expect(resultado.tipo).toBe('arrecadacao');
  return resultado as BoletoArrecadacao;
}

/** Oráculo independente para a linha digitável de arrecadação (identificador 6 a 9). */
function linhaArrecadacaoConfere(linha: string): boolean {
  const id = Number(linha[2]);
  const dv = id <= 7 ? dvModulo10 : dvModulo11Arrecadacao;
  const blocos = [0, 1, 2, 3].map((i) => linha.slice(i * 12, i * 12 + 11));
  const blocosOk = blocos.every((b, i) => Number(linha[i * 12 + 11]) === dv(b));
  const codigo = blocos.join('');
  return blocosOk && Number(codigo[3]) === dv(codigo.slice(0, 3) + codigo.slice(4));
}

describe('arrecadação: exemplo do leiaute FEBRABAN', () => {
  // Leiaute "Código de Barras" da FEBRABAN (versão 8), exemplo de código de barras:
  // https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20-%20C%C3%B3digo%20de%20Barras%20-%20Vers%C3%A3o%208%20-%2011_05_2026.pdf
  // O exemplo usa o identificador de valor "2", que não existe na tabela atual (6 a 9).
  const EXEMPLO_FEBRABAN = '82210000215048200974123220154098290108605940';

  it('reconhece o exemplo, mas aponta o identificador de valor fora da tabela vigente', () => {
    const b = arrecadacao(lerBoleto(EXEMPLO_FEBRABAN));
    expect(b.valido).toBe(false);
    expect(b.erros).toEqual(['Identificador de valor inválido: 2 (esperado 6, 7, 8 ou 9).']);
    expect(b.segmento).toEqual({ codigo: 2, descricao: 'Saneamento' });
    expect(b.modulo).toBeNull();
    expect(b.linhaDigitavel).toBeNull();
    expect(() => codigoBarrasParaLinhaDigitavel(EXEMPLO_FEBRABAN)).toThrow(ErroBoleto);
  });

  it('o DV geral do exemplo (1) confere pelo módulo 10, como no documento', () => {
    expect(EXEMPLO_FEBRABAN[3]).toBe('1');
    expect(dvModulo10(EXEMPLO_FEBRABAN.slice(0, 3) + EXEMPLO_FEBRABAN.slice(4))).toBe(1);
  });
});

describe('arrecadação: segmentos e identificadores', () => {
  it.each(Object.entries(SEGMENTOS))('segmento %s = %s', (codigo, descricao) => {
    const b = arrecadacao(lerBoleto(montarArrecadacao({ segmento: Number(codigo) }).linhaDigitavel));
    expect(b.valido).toBe(true);
    expect(b.segmento).toEqual({ codigo: Number(codigo), descricao });
  });

  it.each([0, 8])('segmento %i não existe e é apontado', (segmento) => {
    const b = arrecadacao(lerBoleto(montarArrecadacao({ segmento }).codigoBarras));
    expect(b.valido).toBe(false);
    expect(b.erros).toEqual([`Segmento inválido: ${segmento} (esperado 1 a 7 ou 9).`]);
    expect(b.segmento.descricao).toBeNull();
  });

  it.each([
    [6, 10, true],
    [7, 10, false],
    [8, 11, true],
    [9, 11, false],
  ] as const)('identificador %i usa módulo %i (valor efetivo: %s)', (identificador, modulo, efetivo) => {
    const b = arrecadacao(lerBoleto(montarArrecadacao({ identificador, valorCentavos: 15990 }).linhaDigitavel));
    expect(b.valido).toBe(true);
    expect(b.identificadorValor).toBe(identificador);
    expect(b.modulo).toBe(modulo);
    expect(b.valorEfetivo).toBe(efetivo);
    expect(b.valor).toBe(efetivo ? 159.9 : null);
    expect(b.valorCentavos).toBe(efetivo ? 15990 : null);
  });

  it('identificador 5 é rejeitado no código de barras e na linha', () => {
    const codigo = '8250' + '0'.repeat(40);
    expect(arrecadacao(lerBoleto(codigo)).erros).toContain('Identificador de valor inválido: 5 (esperado 6, 7, 8 ou 9).');
    const linha = '8250'.padEnd(48, '0');
    const b = arrecadacao(lerBoleto(linha));
    expect(b.valido).toBe(false);
    expect(b.linhaDigitavel).toBe(linha);
  });

  it('código da empresa: 4 dígitos em geral, 8 (raiz do CNPJ) no segmento 6', () => {
    const geral = arrecadacao(lerBoleto(montarArrecadacao({ segmento: 3, empresa: '1234' }).codigoBarras));
    expect(geral.codigoEmpresa).toBe('1234');
    const carne = arrecadacao(lerBoleto(montarArrecadacao({ segmento: 6, empresa: '12345678' }).codigoBarras));
    expect(carne.codigoEmpresa).toBe('12345678');
  });

  it('valor máximo de 11 dígitos (R$ 999.999.999,99)', () => {
    const b = arrecadacao(lerBoleto(montarArrecadacao({ valorCentavos: 99_999_999_999 }).codigoBarras));
    expect(b.valor).toBe(999_999_999.99);
  });

  it('formata a linha em 4 blocos com hífen', () => {
    const { linhaDigitavel } = montarArrecadacao({ segmento: 3, valorCentavos: 12345 });
    const b = arrecadacao(lerBoleto(linhaDigitavel));
    expect(b.linhaDigitavelFormatada).toMatch(/^\d{11}-\d \d{11}-\d \d{11}-\d \d{11}-\d$/);
    expect(b.linhaDigitavelFormatada?.replace(/\D/g, '')).toBe(linhaDigitavel);
  });
});

describe('arrecadação: boletos gerados', () => {
  const aleatorio = criarAleatorio(48);
  const segmentos = [1, 2, 3, 4, 5, 6, 7, 9];
  const casos = Array.from({ length: 200 }, () => {
    const segmento = segmentos[inteiro(aleatorio, 0, segmentos.length - 1)] ?? 1;
    const empresa = digitos(aleatorio, segmento === 6 ? 8 : 4);
    return {
      segmento,
      identificador: (6 + inteiro(aleatorio, 0, 3)) as 6 | 7 | 8 | 9,
      valorCentavos: inteiro(aleatorio, 0, 99_999_999_999),
      empresa,
      campoLivre: digitos(aleatorio, 29 - empresa.length),
    };
  });

  it('lê 200 boletos pelos dois formatos com os mesmos dados', () => {
    for (const caso of casos) {
      const { codigoBarras, linhaDigitavel } = montarArrecadacao(caso);
      for (const entrada of [codigoBarras, linhaDigitavel]) {
        const b = arrecadacao(lerBoleto(entrada));
        expect(b.valido, b.erros.join(' ')).toBe(true);
        expect(b.codigoBarras).toBe(codigoBarras);
        expect(b.linhaDigitavel).toBe(linhaDigitavel);
        expect(b.segmento.codigo).toBe(caso.segmento);
        expect(b.codigoEmpresa).toBe(caso.empresa);
        expect(b.valorCentavos).toBe(caso.identificador % 2 === 0 ? caso.valorCentavos : null);
      }
    }
  });

  it('ida e volta linha <-> código em 200 boletos', () => {
    for (const caso of casos) {
      const { codigoBarras, linhaDigitavel } = montarArrecadacao(caso);
      expect(linhaDigitavelParaCodigoBarras(linhaDigitavel)).toBe(codigoBarras);
      expect(codigoBarrasParaLinhaDigitavel(codigoBarras)).toBe(linhaDigitavel);
    }
  });

  it('adulterações: a biblioteca concorda com o oráculo em todas as posições e trocas', () => {
    let total = 0;
    let detectadas = 0;
    for (const caso of casos.slice(0, 20)) {
      const { linhaDigitavel } = montarArrecadacao(caso);
      for (let posicao = 3; posicao < 48; posicao++) {
        for (let incremento = 1; incremento <= 9; incremento++) {
          const adulterada = adulterar(linhaDigitavel, posicao, incremento);
          const valido = lerBoleto(adulterada).valido;
          expect(valido).toBe(linhaArrecadacaoConfere(adulterada));
          total++;
          if (!valido) detectadas++;
        }
      }
    }
    // Todo dígito da linha é coberto por 2 DVs; no módulo 11 raríssimas trocas escapam de ambos.
    expect(detectadas / total).toBeGreaterThan(0.99);
  });
});

describe('arrecadação: dígitos adulterados', () => {
  const mod10 = montarArrecadacao({ segmento: 1, identificador: 6, valorCentavos: 4250, empresa: '0042' });
  const mod11 = montarArrecadacao({ segmento: 5, identificador: 8, valorCentavos: 98765, empresa: '7777' });

  it.each([
    [1, 5],
    [2, 15],
    [3, 30],
    [4, 40],
  ])('módulo 10: alterar a linha no bloco %i acusa o DV do bloco', (bloco, posicao) => {
    const b = lerBoleto(adulterar(mod10.linhaDigitavel, posicao));
    expect(b.valido).toBe(false);
    expect(b.erros[0]).toMatch(new RegExp(`^Dígito verificador do bloco ${bloco} inválido`));
  });

  it('módulo 11: alterar o DV de um bloco acusa só aquele bloco', () => {
    const b = lerBoleto(adulterar(mod11.linhaDigitavel, 23, 3));
    expect(b.valido).toBe(false);
    expect(b.erros).toHaveLength(1);
    expect(b.erros[0]).toMatch(/^Dígito verificador do bloco 2 inválido/);
  });

  it('alterar o DV geral no código de barras acusa o DV geral (módulos 10 e 11)', () => {
    for (const { codigoBarras } of [mod10, mod11]) {
      const b = lerBoleto(adulterar(codigoBarras, 3));
      expect(b.valido).toBe(false);
      expect(b.erros).toHaveLength(1);
      expect(b.erros[0]).toMatch(/^Dígito verificador geral inválido/);
    }
  });

  it('módulo 10: qualquer troca de um dígito no código de barras é detectada', () => {
    for (let posicao = 4; posicao < 44; posicao++) {
      for (let incremento = 1; incremento <= 9; incremento++) {
        expect(lerBoleto(adulterar(mod10.codigoBarras, posicao, incremento)).valido).toBe(false);
      }
    }
  });
});

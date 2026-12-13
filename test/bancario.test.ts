import { describe, expect, it } from 'vitest';
import {
  codigoBarrasParaLinhaDigitavel,
  lerBoleto,
  linhaDigitavelParaCodigoBarras,
  type BoletoBancario,
  type ResultadoBoleto,
} from '../src/index.js';
import {
  adulterar,
  criarAleatorio,
  digitos,
  dvModulo10,
  dvModulo11Bancario,
  fatorDe,
  inteiro,
  montarBancario,
  somarDias,
} from './gerador.js';

function bancario(resultado: ResultadoBoleto): BoletoBancario {
  expect(resultado.tipo).toBe('bancario');
  return resultado as BoletoBancario;
}

/** Oráculo independente: o código de barras bancário confere? */
function codigoBancarioConfere(codigo: string): boolean {
  return Number(codigo[4]) === dvModulo11Bancario(codigo.slice(0, 4) + codigo.slice(5));
}

/** Oráculo independente: a linha digitável bancária confere? */
function linhaBancariaConfere(linha: string): boolean {
  const campos: Array<[number, number]> = [
    [0, 9],
    [10, 20],
    [21, 31],
  ];
  const camposOk = campos.every(([ini, fim]) => Number(linha[fim]) === dvModulo10(linha.slice(ini, fim)));
  const codigo =
    linha.slice(0, 4) + linha[32] + linha.slice(33, 47) + linha.slice(4, 9) + linha.slice(10, 20) + linha.slice(21, 31);
  return camposOk && codigoBancarioConfere(codigo);
}

describe('boleto bancário: exemplos de documentação oficial', () => {
  // Santander, "Código de Barras" v36 (abril/2025), exemplo de composição do código de barras:
  // https://cms.santander.com.br/sites/WPS/documentos/arq-cobranca-barras-port-jul22/25-05-06_134319_codigo-de+barras-santander-abril-2025-v36-ptbr.pdf
  const SANTANDER = '03398204600000273719028203356661245780020101';

  it('valida o código de barras do manual do Santander e extrai os dados', () => {
    const b = bancario(lerBoleto(SANTANDER, { dataReferencia: '2003-05-01' }));
    expect(b.valido).toBe(true);
    expect(b.erros).toEqual([]);
    expect(b.formato).toBe('codigo-de-barras');
    expect(b.banco).toEqual({ codigo: '033', nome: 'Banco Santander (Brasil) S.A.' });
    expect(b.moeda).toBe('9');
    expect(b.fatorVencimento).toBe(2046);
    expect(b.valor).toBe(273.71);
    expect(b.valorCentavos).toBe(27371);
    expect(b.vencimentoISO).toBe('2003-05-15');
    expect(b.vencimento?.toISOString()).toBe('2003-05-15T00:00:00.000Z');
    expect(b.campoLivre).toBe('9028203356661245780020101');
  });

  it('o mesmo fator 2046, lido em 2026, cai no novo ciclo (04/01/2028)', () => {
    const b = bancario(lerBoleto(SANTANDER, { dataReferencia: '2026-12-13' }));
    expect(b.vencimentoISO).toBe('2028-01-04');
  });

  it('converte o código do manual do Santander em linha digitável e volta', () => {
    const linha = codigoBarrasParaLinhaDigitavel(SANTANDER);
    expect(linha).toHaveLength(47);
    expect(linhaBancariaConfere(linha)).toBe(true);
    expect(linhaDigitavelParaCodigoBarras(linha)).toBe(SANTANDER);
  });

  // Bradesco, "Layout da Cobrança", exemplo de linha digitável (campos 1 a 3 com DAC 2, 3 e 5):
  // https://banco.bradesco/assets/pessoajuridica/pdf/4008-524-0121-layout-cobranca-versao-portugues.pdf
  it('valida a linha digitável do manual do Bradesco (DVs dos campos 2, 3 e 5; DV geral 7)', () => {
    const b = bancario(lerBoleto('23790.03102 40031.772003 28009.527905 7 10010000000000', { dataReferencia: '2000-07-01' }));
    expect(b.valido).toBe(true);
    expect(b.erros).toEqual([]);
    expect(b.banco).toEqual({ codigo: '237', nome: 'Banco Bradesco S.A.' });
    expect(b.fatorVencimento).toBe(1001);
    expect(b.vencimentoISO).toBe('2000-07-04');
    expect(b.valorCentavos).toBe(0);
    expect(b.codigoBarras).toBe('23797100100000000000031040031772002800952790');
  });
});

describe('boleto bancário: boletos gerados', () => {
  const aleatorio = criarAleatorio(20250222);
  const casos = Array.from({ length: 200 }, () => {
    const venc = somarDias('2000-07-03', inteiro(aleatorio, 0, 16000));
    return {
      // Códigos de banco não começam com 8 (o produto 8 é reservado à arrecadação).
      banco: String(inteiro(aleatorio, 1, 799)).padStart(3, '0'),
      venc,
      fator: fatorDe(venc),
      valorCentavos: inteiro(aleatorio, 0, 9_999_999_999),
      campoLivre: digitos(aleatorio, 25),
    };
  });

  it('lê 200 boletos gerados pelos dois formatos e extrai os mesmos dados', () => {
    for (const caso of casos) {
      const { codigoBarras, linhaDigitavel } = montarBancario(caso);
      const pelaLinha = bancario(lerBoleto(linhaDigitavel, { dataReferencia: caso.venc }));
      const peloCodigo = bancario(lerBoleto(codigoBarras, { dataReferencia: caso.venc }));
      for (const b of [pelaLinha, peloCodigo]) {
        expect(b.valido, b.erros.join(' ')).toBe(true);
        expect(b.codigoBarras).toBe(codigoBarras);
        expect(b.linhaDigitavel).toBe(linhaDigitavel);
        expect(b.banco.codigo).toBe(caso.banco);
        expect(b.valorCentavos).toBe(caso.valorCentavos);
        expect(b.valor).toBe(caso.valorCentavos / 100);
        expect(b.fatorVencimento).toBe(caso.fator);
        expect(b.vencimentoISO).toBe(caso.venc);
        expect(b.campoLivre).toBe(caso.campoLivre);
      }
      expect(pelaLinha.formato).toBe('linha-digitavel');
      expect(peloCodigo.formato).toBe('codigo-de-barras');
    }
  });

  it('ida e volta linha -> código -> linha em 200 boletos', () => {
    for (const caso of casos) {
      const { codigoBarras, linhaDigitavel } = montarBancario(caso);
      expect(linhaDigitavelParaCodigoBarras(linhaDigitavel)).toBe(codigoBarras);
      expect(codigoBarrasParaLinhaDigitavel(codigoBarras)).toBe(linhaDigitavel);
      expect(codigoBarrasParaLinhaDigitavel(linhaDigitavelParaCodigoBarras(linhaDigitavel))).toBe(linhaDigitavel);
    }
  });

  it('fatores dos dois ciclos: 21/02/2025 (9999) e 22/02/2025 (1000)', () => {
    const antes = bancario(lerBoleto(montarBancario({ fator: 9999 }).linhaDigitavel, { dataReferencia: '2025-02-20' }));
    const depois = bancario(lerBoleto(montarBancario({ fator: 1000 }).linhaDigitavel, { dataReferencia: '2025-02-20' }));
    expect(antes.vencimentoISO).toBe('2025-02-21');
    expect(depois.vencimentoISO).toBe('2025-02-22');
    const antigo = bancario(lerBoleto(montarBancario({ fator: 1000 }).linhaDigitavel, { dataReferencia: '2000-06-01' }));
    expect(antigo.vencimentoISO).toBe('2000-07-03');
  });

  it('fator 0000 significa sem vencimento e valor zero é aceito', () => {
    const b = bancario(lerBoleto(montarBancario({ fator: 0, valorCentavos: 0 }).codigoBarras));
    expect(b.valido).toBe(true);
    expect(b.fatorVencimento).toBe(0);
    expect(b.vencimento).toBeNull();
    expect(b.vencimentoISO).toBeNull();
    expect(b.valor).toBe(0);
  });

  it('valor máximo de 10 dígitos (R$ 99.999.999,99)', () => {
    const b = bancario(lerBoleto(montarBancario({ valorCentavos: 9_999_999_999 }).linhaDigitavel));
    expect(b.valor).toBe(99_999_999.99);
  });

  it('banco fora da tabela continua válido, só sem nome', () => {
    const b = bancario(lerBoleto(montarBancario({ banco: '999' }).linhaDigitavel));
    expect(b.valido).toBe(true);
    expect(b.banco).toEqual({ codigo: '999', nome: null });
  });

  it('moeda diferente de 9 é apontada como erro', () => {
    const b = bancario(lerBoleto(montarBancario({ moeda: '0' }).codigoBarras));
    expect(b.valido).toBe(false);
    expect(b.erros).toEqual(['Código de moeda inválido: 0 (esperado 9 = real).']);
  });

  it('código 988 (Situação 2 da Convenção da Cobrança) não tem a moeda conferida', () => {
    const b = bancario(lerBoleto(montarBancario({ banco: '988', moeda: '0' }).codigoBarras));
    expect(b.valido).toBe(true);
    expect(b.moeda).toBe('0');
  });
});

describe('boleto bancário: dígitos adulterados', () => {
  const { codigoBarras, linhaDigitavel } = montarBancario({
    banco: '341',
    fator: 1500,
    valorCentavos: 123456,
    campoLivre: '1092345678901234567890123',
  });

  it.each([
    [0, 1],
    [4, 1],
    [9, 1],
    [12, 2],
    [20, 2],
    [25, 3],
    [31, 3],
  ])('alterar a posição %i da linha acusa o DV do campo %i', (posicao, campo) => {
    const b = lerBoleto(adulterar(linhaDigitavel, posicao));
    expect(b.valido).toBe(false);
    expect(b.erros.some((e) => e.includes(`campo ${campo}`))).toBe(true);
  });

  it('alterar o DV geral (campo 4) acusa o DV geral', () => {
    const b = lerBoleto(adulterar(linhaDigitavel, 32));
    expect(b.valido).toBe(false);
    expect(b.erros.some((e) => e.startsWith('Dígito verificador geral inválido'))).toBe(true);
  });

  it('a mensagem informa o DV esperado e o encontrado', () => {
    const b = lerBoleto(adulterar(linhaDigitavel, 9));
    const esperado = linhaDigitavel[9];
    const encontrado = (Number(esperado) + 1) % 10;
    expect(b.erros).toContain(`Dígito verificador do campo 1 inválido: esperado ${esperado}, encontrado ${encontrado}.`);
  });

  it('qualquer troca de um dígito nos campos 1 a 4 é detectada (todas as posições e trocas)', () => {
    for (let posicao = 0; posicao <= 32; posicao++) {
      for (let incremento = 1; incremento <= 9; incremento++) {
        expect(lerBoleto(adulterar(linhaDigitavel, posicao, incremento)).valido).toBe(false);
      }
    }
  });

  it('no campo 5 e no código de barras, a detecção concorda com o oráculo do módulo 11', () => {
    // O módulo 11 bancário mapeia os restos 0, 1 e 10 para o DV 1; algumas trocas
    // raras não são detectáveis por definição. O teste exige que a biblioteca
    // concorde exatamente com o cálculo independente.
    let detectadas = 0;
    let total = 0;
    for (let posicao = 33; posicao < 47; posicao++) {
      for (let incremento = 1; incremento <= 9; incremento++) {
        const adulterada = adulterar(linhaDigitavel, posicao, incremento);
        const valido = lerBoleto(adulterada).valido;
        expect(valido).toBe(linhaBancariaConfere(adulterada));
        total++;
        if (!valido) detectadas++;
      }
    }
    for (let posicao = 0; posicao < 44; posicao++) {
      if (posicao === 3) continue; // moeda tem regra própria
      for (let incremento = 1; incremento <= 9; incremento++) {
        const adulterado = adulterar(codigoBarras, posicao, incremento);
        const valido = lerBoleto(adulterado).valido;
        expect(valido).toBe(codigoBancarioConfere(adulterado));
        total++;
        if (!valido) detectadas++;
      }
    }
    expect(detectadas / total).toBeGreaterThan(0.85);
  });

  it('trocar dois dígitos vizinhos de um campo é detectado (341 -> 314)', () => {
    const l = linhaDigitavel;
    expect(l.slice(0, 3)).toBe('341');
    const trocada = '314' + l.slice(3);
    expect(lerBoleto(trocada).valido).toBe(false);
  });
});

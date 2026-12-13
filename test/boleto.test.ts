import { describe, expect, it } from 'vitest';
import {
  BANCOS,
  codigoBarrasParaLinhaDigitavel,
  ErroBoleto,
  formatar,
  identificarFormato,
  identificarTipo,
  lerBoleto,
  limpar,
  linhaDigitavelParaCodigoBarras,
  nomeBanco,
  validarBoleto,
} from '../src/index.js';
import { montarArrecadacao, montarBancario } from './gerador.js';

const BANCARIO = montarBancario({ banco: '104', fator: 1234, valorCentavos: 10000, campoLivre: '1234567890123456789012345' });
const ARRECADACAO = montarArrecadacao({ segmento: 3, identificador: 6, valorCentavos: 8990, empresa: '0123' });

describe('limpar', () => {
  it('remove tudo o que não é dígito', () => {
    expect(limpar('00190.00009 01234.567890\n12345-6')).toBe('001900000901234567890123456');
    expect(limpar('')).toBe('');
    expect(limpar('abc')).toBe('');
  });
});

describe('formatar', () => {
  it('formata linha bancária no padrão AAAAA.AAAAA BBBBB.BBBBBB CCCCC.CCCCCC D EEEEEEEEEEEEEE', () => {
    expect(formatar(BANCARIO.linhaDigitavel)).toMatch(/^\d{5}\.\d{5} \d{5}\.\d{6} \d{5}\.\d{6} \d \d{14}$/);
    expect(limpar(formatar(BANCARIO.linhaDigitavel))).toBe(BANCARIO.linhaDigitavel);
  });

  it('converte código de barras bancário antes de formatar', () => {
    expect(formatar(BANCARIO.codigoBarras)).toBe(formatar(BANCARIO.linhaDigitavel));
  });

  it('formata arrecadação em 4 blocos XXXXXXXXXXX-D', () => {
    const formatada = formatar(ARRECADACAO.codigoBarras);
    expect(formatada).toMatch(/^(\d{11}-\d ){3}\d{11}-\d$/);
    expect(limpar(formatada)).toBe(ARRECADACAO.linhaDigitavel);
  });

  it('é idempotente e aceita entrada já formatada', () => {
    const uma = formatar(BANCARIO.linhaDigitavel);
    expect(formatar(uma)).toBe(uma);
  });

  it('não confere DVs, mas exige estrutura', () => {
    expect(() => formatar('123')).toThrow(ErroBoleto);
    expect(() => formatar('abc')).toThrow(/Caracteres inválidos/);
  });
});

describe('identificarTipo e identificarFormato', () => {
  it.each([
    [BANCARIO.linhaDigitavel, 'bancario', 'linha-digitavel'],
    [BANCARIO.codigoBarras, 'bancario', 'codigo-de-barras'],
    [ARRECADACAO.linhaDigitavel, 'arrecadacao', 'linha-digitavel'],
    [ARRECADACAO.codigoBarras, 'arrecadacao', 'codigo-de-barras'],
  ])('%s -> %s / %s', (entrada, tipo, formato) => {
    expect(identificarTipo(entrada)).toBe(tipo);
    expect(identificarFormato(entrada)).toBe(formato);
  });

  it('não confere DVs: só a estrutura', () => {
    expect(identificarTipo('1'.repeat(47))).toBe('bancario');
    expect(identificarTipo('8'.repeat(44))).toBe('arrecadacao');
  });

  it.each(['', '123', '1'.repeat(46), '1'.repeat(48), '9'.repeat(49), '0019X' + '0'.repeat(42)])(
    'retorna null para %j',
    (entrada) => {
      expect(identificarTipo(entrada)).toBeNull();
      expect(identificarFormato(entrada)).toBeNull();
    },
  );
});

describe('conversões', () => {
  it('lança ErroBoleto quando o formato de entrada está trocado', () => {
    expect(() => linhaDigitavelParaCodigoBarras(BANCARIO.codigoBarras)).toThrow(ErroBoleto);
    expect(() => codigoBarrasParaLinhaDigitavel(BANCARIO.linhaDigitavel)).toThrow(ErroBoleto);
    expect(() => codigoBarrasParaLinhaDigitavel(ARRECADACAO.linhaDigitavel)).toThrow(ErroBoleto);
  });

  it('lança ErroBoleto para tamanho inválido', () => {
    expect(() => linhaDigitavelParaCodigoBarras('1234')).toThrow(
      'Quantidade de dígitos inválida: 4 (esperado 44, 47 ou 48).',
    );
  });

  it('aceita pontos, espaços e hífens na entrada', () => {
    expect(linhaDigitavelParaCodigoBarras(formatar(BANCARIO.linhaDigitavel))).toBe(BANCARIO.codigoBarras);
    expect(linhaDigitavelParaCodigoBarras(formatar(ARRECADACAO.linhaDigitavel))).toBe(ARRECADACAO.codigoBarras);
  });

  it('ErroBoleto é instância de Error com nome próprio', () => {
    try {
      linhaDigitavelParaCodigoBarras('');
      expect.unreachable();
    } catch (erro) {
      expect(erro).toBeInstanceOf(Error);
      expect(erro).toBeInstanceOf(ErroBoleto);
      expect((erro as Error).name).toBe('ErroBoleto');
    }
  });
});

describe('lerBoleto: entradas inválidas', () => {
  it.each([
    ['', 'Entrada vazia: informe a linha digitável ou o código de barras.'],
    ['   ', 'Entrada vazia: informe a linha digitável ou o código de barras.'],
    ['12345', 'Quantidade de dígitos inválida: 5 (esperado 44, 47 ou 48).'],
    ['1'.repeat(45), 'Quantidade de dígitos inválida: 45 (esperado 44, 47 ou 48).'],
    ['1'.repeat(48), 'Linha digitável de 48 dígitos (arrecadação) deve começar com 8.'],
    ['0019A0000901234', 'Caracteres inválidos: "A".'],
    ['00190/00009 R$ 10', 'Caracteres inválidos: "/", "R", "$".'],
  ])('%j -> %s', (entrada, erro) => {
    const r = lerBoleto(entrada);
    expect(r.tipo).toBe('desconhecido');
    expect(r.valido).toBe(false);
    expect(r.erros).toEqual([erro]);
    expect(r.codigoBarras).toBeNull();
  });

  it('não lança para entrada que não é string', () => {
    expect(lerBoleto(undefined as unknown as string).valido).toBe(false);
  });

  it('lança ErroBoleto só quando a data de referência é inválida', () => {
    expect(() => lerBoleto(BANCARIO.linhaDigitavel, { dataReferencia: '2025-13-01' })).toThrow(ErroBoleto);
  });

  it('aceita a linha com espaços, pontos, quebras de linha e tabulação', () => {
    const r = lerBoleto(`  ${formatar(BANCARIO.linhaDigitavel).replace(' ', '\n\t')}  `);
    expect(r.valido).toBe(true);
  });

  it('linha bancária com DVs corretos mas um dígito a mais ou a menos é rejeitada', () => {
    expect(lerBoleto(BANCARIO.linhaDigitavel + '0').tipo).toBe('desconhecido');
    expect(lerBoleto(BANCARIO.linhaDigitavel.slice(1)).tipo).toBe('desconhecido');
  });
});

describe('validarBoleto', () => {
  it('true para boletos íntegros, false para os demais', () => {
    expect(validarBoleto(BANCARIO.linhaDigitavel)).toBe(true);
    expect(validarBoleto(BANCARIO.codigoBarras)).toBe(true);
    expect(validarBoleto(ARRECADACAO.linhaDigitavel)).toBe(true);
    expect(validarBoleto(ARRECADACAO.codigoBarras)).toBe(true);
    expect(validarBoleto('0'.repeat(47))).toBe(false);
    expect(validarBoleto('qualquer coisa')).toBe(false);
  });
});

describe('nomeBanco e BANCOS', () => {
  it.each([
    ['001', 'Banco do Brasil S.A.'],
    ['104', 'Caixa Econômica Federal'],
    ['237', 'Banco Bradesco S.A.'],
    ['341', 'Itaú Unibanco S.A.'],
  ])('%s -> %s', (codigo, nome) => {
    expect(nomeBanco(codigo)).toBe(nome);
  });

  it('aceita número e código sem zeros à esquerda', () => {
    expect(nomeBanco(1)).toBe('Banco do Brasil S.A.');
    expect(nomeBanco('33')).toBe('Banco Santander (Brasil) S.A.');
  });

  it('retorna null para códigos desconhecidos ou malformados', () => {
    expect(nomeBanco('999')).toBeNull();
    expect(nomeBanco('1234')).toBeNull();
    expect(nomeBanco('abc')).toBeNull();
  });

  it('a tabela é imutável e só tem códigos de 3 dígitos', () => {
    expect(Object.isFrozen(BANCOS)).toBe(true);
    for (const codigo of Object.keys(BANCOS)) expect(codigo).toMatch(/^\d{3}$/);
  });

  it('lerBoleto preenche o nome do banco', () => {
    const r = lerBoleto(BANCARIO.linhaDigitavel);
    expect(r.tipo === 'bancario' && r.banco.nome).toBe('Caixa Econômica Federal');
  });
});

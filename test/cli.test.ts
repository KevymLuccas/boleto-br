import { describe, expect, it } from 'vitest';
import { AJUDA, executarCli } from '../src/cli-core.js';
import { formatar } from '../src/index.js';
import { adulterar, montarArrecadacao, montarBancario } from './gerador.js';

const BANCARIO = montarBancario({ banco: '237', fator: 1000, valorCentavos: 123456, campoLivre: '0'.repeat(24) + '1' });
const ARRECADACAO = montarArrecadacao({ segmento: 2, identificador: 8, valorCentavos: 4567, empresa: '0099' });

describe('linha de comando', () => {
  it('imprime o resumo em português de um boleto bancário válido (código 0)', () => {
    const { codigo, saida } = executarCli([BANCARIO.linhaDigitavel, '--referencia', '2025-03-01']);
    expect(codigo).toBe(0);
    expect(saida).toContain('Boleto bancário (linha digitável) - VÁLIDO');
    expect(saida).toContain('Banco:            237 - Banco Bradesco S.A.');
    expect(saida).toContain('Valor:            R$ 1.234,56');
    expect(saida).toContain('Vencimento:       22/02/2025 (fator 1000)');
    expect(saida).toContain(`Código de barras: ${BANCARIO.codigoBarras}`);
  });

  it('a mesma linha com outra referência cai no primeiro ciclo', () => {
    const { saida } = executarCli([BANCARIO.codigoBarras, '--referencia=2000-07-01']);
    expect(saida).toContain('Vencimento:       03/07/2000 (fator 1000)');
  });

  it('aceita a linha digitável colada sem aspas (vários argumentos)', () => {
    const pedacos = formatar(BANCARIO.linhaDigitavel).split(' ');
    expect(pedacos).toHaveLength(5);
    expect(executarCli(pedacos).codigo).toBe(0);
  });

  it('resume um boleto de arrecadação', () => {
    const { codigo, saida } = executarCli([ARRECADACAO.codigoBarras]);
    expect(codigo).toBe(0);
    expect(saida).toContain('Boleto de arrecadação (convênio) (código de barras) - VÁLIDO');
    expect(saida).toContain('Segmento:         2 - Saneamento');
    expect(saida).toContain('Valor:            R$ 45,67');
    expect(saida).toContain('Empresa/órgão:    0099');
  });

  it('valor de referência e boleto sem vencimento', () => {
    const ref = montarArrecadacao({ identificador: 7, valorCentavos: 100 });
    expect(executarCli([ref.linhaDigitavel]).saida).toContain('valor de referência (identificador 7)');
    const semVenc = montarBancario({ fator: 0, valorCentavos: 0 });
    const { saida } = executarCli([semVenc.codigoBarras]);
    expect(saida).toContain('sem vencimento (fator 0000)');
    expect(saida).toContain('não informado no boleto');
  });

  it('boleto inválido: código 1 e lista de problemas', () => {
    const { codigo, saida } = executarCli([adulterar(BANCARIO.linhaDigitavel, 2)]);
    expect(codigo).toBe(1);
    expect(saida).toContain('INVÁLIDO');
    expect(saida).toContain('Problemas encontrados:');
    expect(saida).toContain('Dígito verificador do campo 1 inválido');
  });

  it('entrada que não é boleto: código 1', () => {
    const { codigo, saida } = executarCli(['123']);
    expect(codigo).toBe(1);
    expect(saida).toContain('Entrada não reconhecida como boleto - INVÁLIDO');
  });

  it('--json imprime o resultado de lerBoleto', () => {
    const { codigo, saida } = executarCli(['--json', BANCARIO.codigoBarras, '--referencia', '2025-03-01']);
    expect(codigo).toBe(0);
    const json = JSON.parse(saida);
    expect(json).toMatchObject({
      tipo: 'bancario',
      valido: true,
      valor: 1234.56,
      vencimentoISO: '2025-02-22',
      vencimento: '2025-02-22T00:00:00.000Z',
    });
  });

  it('ajuda e uso incorreto', () => {
    expect(executarCli(['--help'])).toEqual({ codigo: 0, saida: AJUDA });
    expect(executarCli(['-h'])).toEqual({ codigo: 0, saida: AJUDA });
    expect(executarCli([])).toEqual({ codigo: 2, saida: AJUDA });
    expect(executarCli(['--referencia']).codigo).toBe(2);
    expect(executarCli(['--xyz', BANCARIO.codigoBarras]).codigo).toBe(2);
    const dataRuim = executarCli([BANCARIO.codigoBarras, '--referencia', '2025-02-30']);
    expect(dataRuim.codigo).toBe(2);
    expect(dataRuim.saida).toMatch(/^erro: /);
  });
});

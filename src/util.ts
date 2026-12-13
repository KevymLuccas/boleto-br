/** Erro lançado quando a entrada não tem a estrutura de um boleto. */
export class ErroBoleto extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroBoleto';
  }
}

/**
 * Remove tudo o que não for dígito: pontos, espaços, hífens, quebras de linha etc.
 *
 * @example limpar('23793.38128 60000.000003') // '237933812860000000003'
 */
export function limpar(entrada: string): string {
  return String(entrada ?? '').replace(/\D/g, '');
}

/** Separadores aceitos ao colar uma linha digitável: espaços, pontos e hífens. */
const SEPARADOR = /[\s.\-]/;

/** Caracteres (únicos, na ordem em que aparecem) que não são dígitos nem separadores aceitos. */
export function caracteresInvalidos(entrada: string): string[] {
  const encontrados: string[] = [];
  for (const caractere of String(entrada ?? '')) {
    if (/\d/.test(caractere) || SEPARADOR.test(caractere)) continue;
    if (!encontrados.includes(caractere)) encontrados.push(caractere);
  }
  return encontrados;
}

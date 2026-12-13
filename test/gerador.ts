/**
 * Gerador de boletos fictícios para os testes.
 *
 * Os dígitos verificadores são calculados aqui com implementações próprias e
 * propositalmente diferentes das de `src/` (pesos montados em tabela, soma dos
 * algarismos por string), para que os testes não confiram a biblioteca contra
 * ela mesma. Nenhum número gerado corresponde a um boleto real.
 */

function pesoModulo10(posicaoDaDireita: number): number {
  return posicaoDaDireita % 2 === 0 ? 2 : 1;
}

export function dvModulo10(numero: string): number {
  const soma = [...numero]
    .map((d, i) => String(Number(d) * pesoModulo10(numero.length - 1 - i)))
    .join('')
    .split('')
    .reduce((acc, d) => acc + Number(d), 0);
  return (10 - (soma % 10)) % 10;
}

function somaPesos2a9(numero: string): number {
  return [...numero].reduce((acc, d, i) => acc + Number(d) * (2 + ((numero.length - 1 - i) % 8)), 0);
}

export function dvModulo11Bancario(numero: string): number {
  const resultado = 11 - (somaPesos2a9(numero) % 11);
  return [0, 10, 11].includes(resultado) ? 1 : resultado;
}

export function dvModulo11Arrecadacao(numero: string): number {
  const resto = somaPesos2a9(numero) % 11;
  return resto <= 1 ? 0 : resto === 10 ? 1 : 11 - resto;
}

/** PRNG determinístico (mulberry32) para que os testes sejam reprodutíveis. */
export function criarAleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function inteiro(aleatorio: () => number, min: number, max: number): number {
  return min + Math.floor(aleatorio() * (max - min + 1));
}

export function digitos(aleatorio: () => number, quantidade: number): string {
  let s = '';
  for (let i = 0; i < quantidade; i++) s += String(Math.floor(aleatorio() * 10));
  return s;
}

const DIA = 86_400_000;
const BASE = Date.UTC(1997, 9, 7);

/** Fator calculado de forma independente: dias desde 07/10/1997, reiniciando em 1000 a partir de 22/02/2025. */
export function fatorDe(iso: string): number {
  const dias = (Date.parse(`${iso}T00:00:00Z`) - BASE) / DIA;
  let fator = dias;
  while (fator > 9999) fator -= 9000;
  return fator;
}

export function somarDias(iso: string, dias: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + dias * DIA).toISOString().slice(0, 10);
}

export interface Gerado {
  codigoBarras: string;
  linhaDigitavel: string;
}

export interface DadosBancario {
  banco?: string;
  moeda?: string;
  fator?: number;
  valorCentavos?: number;
  campoLivre?: string;
}

export function montarBancario(dados: DadosBancario = {}): Gerado {
  const banco = dados.banco ?? '001';
  const moeda = dados.moeda ?? '9';
  const fator = String(dados.fator ?? 1000).padStart(4, '0');
  const valor = String(dados.valorCentavos ?? 0).padStart(10, '0');
  const livre = dados.campoLivre ?? '0000000000000000000000000';
  if (livre.length !== 25) throw new Error('campo livre deve ter 25 dígitos');
  const semDv = banco + moeda + fator + valor + livre;
  const dv = dvModulo11Bancario(semDv);
  const codigoBarras = banco + moeda + dv + fator + valor + livre;
  const c1 = banco + moeda + livre.slice(0, 5);
  const c2 = livre.slice(5, 15);
  const c3 = livre.slice(15, 25);
  const linhaDigitavel =
    c1 + dvModulo10(c1) + c2 + dvModulo10(c2) + c3 + dvModulo10(c3) + dv + fator + valor;
  return { codigoBarras, linhaDigitavel };
}

export interface DadosArrecadacao {
  segmento?: number;
  identificador?: 6 | 7 | 8 | 9;
  valorCentavos?: number;
  empresa?: string;
  campoLivre?: string;
}

export function montarArrecadacao(dados: DadosArrecadacao = {}): Gerado {
  const segmento = String(dados.segmento ?? 2);
  const identificador = dados.identificador ?? 6;
  const valor = String(dados.valorCentavos ?? 0).padStart(11, '0');
  const empresa = dados.empresa ?? '0001';
  const livre = (dados.campoLivre ?? '').padEnd(29 - empresa.length, '0');
  const corpo = valor + empresa + livre; // 40 dígitos
  if (corpo.length !== 40) throw new Error('corpo deve ter 40 dígitos');
  const dvFn = identificador <= 7 ? dvModulo10 : dvModulo11Arrecadacao;
  const cabecalho = '8' + segmento + identificador;
  const dv = dvFn(cabecalho + corpo);
  const codigoBarras = cabecalho + dv + corpo;
  let linhaDigitavel = '';
  for (let i = 0; i < 4; i++) {
    const bloco = codigoBarras.slice(i * 11, i * 11 + 11);
    linhaDigitavel += bloco + dvFn(bloco);
  }
  return { codigoBarras, linhaDigitavel };
}

/** Troca o dígito na posição indicada por outro (sempre diferente). */
export function adulterar(numero: string, posicao: number, incremento = 1): string {
  const novo = (Number(numero[posicao]) + incremento) % 10;
  return numero.slice(0, posicao) + novo + numero.slice(posicao + 1);
}

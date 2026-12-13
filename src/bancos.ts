/**
 * Códigos de compensação mais comuns, conferidos na lista pública de
 * participantes do STR publicada pelo Banco Central do Brasil:
 * https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv
 *
 * A lista é propositalmente curta: inclui só instituições conhecidas que
 * aparecem com frequência em boletos. Códigos ausentes retornam `null`.
 */
export const BANCOS: Readonly<Record<string, string>> = Object.freeze({
  '001': 'Banco do Brasil S.A.',
  '003': 'Banco da Amazônia S.A.',
  '004': 'Banco do Nordeste do Brasil S.A.',
  '021': 'Banestes S.A. Banco do Estado do Espírito Santo',
  '033': 'Banco Santander (Brasil) S.A.',
  '037': 'Banco do Estado do Pará S.A.',
  '041': 'Banco do Estado do Rio Grande do Sul S.A. (Banrisul)',
  '047': 'Banco do Estado de Sergipe S.A.',
  '070': 'BRB - Banco de Brasília S.A.',
  '077': 'Banco Inter S.A.',
  '084': 'Sisprime do Brasil - Cooperativa de Crédito',
  '085': 'Cooperativa Central de Crédito - Ailos',
  '097': 'Credisis - Central de Cooperativas de Crédito',
  '104': 'Caixa Econômica Federal',
  '133': 'Cresol Confederação',
  '136': 'Unicred do Brasil',
  '197': 'Stone Instituição de Pagamento S.A.',
  '208': 'Banco BTG Pactual S.A.',
  '212': 'Banco Original S.A.',
  '218': 'Banco BS2 S.A.',
  '237': 'Banco Bradesco S.A.',
  '246': 'Banco ABC Brasil S.A.',
  '260': 'Nu Pagamentos S.A. - Instituição de Pagamento',
  '290': 'PagSeguro Internet Instituição de Pagamento S.A.',
  '318': 'Banco BMG S.A.',
  '323': 'Mercado Pago Instituição de Pagamento Ltda.',
  '336': 'Banco C6 S.A.',
  '341': 'Itaú Unibanco S.A.',
  '364': 'Efí S.A. - Instituição de Pagamento',
  '380': 'PicPay Instituição de Pagamento S.A.',
  '389': 'Banco Mercantil do Brasil S.A.',
  '403': 'Cora Sociedade de Crédito, Financiamento e Investimento S.A.',
  '422': 'Banco Safra S.A.',
  '623': 'Banco Pan S.A.',
  '633': 'Banco Rendimento S.A.',
  '643': 'Banco Pine S.A.',
  '655': 'Banco Votorantim S.A.',
  '707': 'Banco Daycoval S.A.',
  '745': 'Banco Citibank S.A.',
  '748': 'Banco Cooperativo Sicredi S.A.',
  '756': 'Banco Cooperativo Sicoob S.A.',
});

/**
 * Nome da instituição pelo código de compensação (3 dígitos; aceita `1` ou `'1'`).
 *
 * @example nomeBanco('341') // 'Itaú Unibanco S.A.'
 */
export function nomeBanco(codigo: string | number): string | null {
  const texto = String(codigo).trim();
  if (!/^\d{1,3}$/.test(texto)) return null;
  return BANCOS[texto.padStart(3, '0')] ?? null;
}

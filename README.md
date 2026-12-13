# boleto-br

[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) ![Testes](https://img.shields.io/badge/testes-165%20passando-2ea44f) ![Dependências](https://img.shields.io/badge/depend%C3%AAncias-zero-blue) ![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)

Lê, valida e converte **boletos brasileiros** — bancários (cobrança) e de arrecadação (contas de consumo e
tributos) — a partir da **linha digitável** ou do **código de barras**.

Biblioteca TypeScript + linha de comando, **sem dependências em tempo de execução**, ESM com tipos, funciona
em Node.js 18+ e no navegador. Já trata o **reinício do fator de vencimento em 22/02/2025**.

<p align="center"><img src="docs/terminal.png" alt="boleto-br rodando no terminal" width="90%"></p>

## O problema

Todo sistema que recebe boleto digitado ou colado pelo usuário (contas a pagar, conciliação, ERP, app de
pagamento) precisa responder às mesmas perguntas: o número está certo? É boleto de banco ou de convênio? Qual o
valor? Quando vence?

As regras estão espalhadas entre a Carta-Circular do Banco Central, o leiaute da FEBRABAN e os manuais de cada
banco, e têm armadilhas: dois módulos 11 diferentes, identificador de valor que muda o módulo dos dígitos
verificadores e, desde fevereiro de 2025, um fator de vencimento que **voltou para 1000** — o mesmo número agora
corresponde a duas datas, separadas por 9000 dias.

O `boleto-br` concentra essas regras num só lugar, com mensagens de erro em português e testes contra a
documentação oficial e contra outras duas bibliotecas populares.

## Recursos

- **Boleto bancário** (47 dígitos na linha, 44 no código de barras): confere os 3 DVs de campo (módulo 10) e o
  DV geral (módulo 11), o código da moeda, e extrai banco, valor, fator e vencimento.
- **Boleto de arrecadação/convênio** (48 dígitos na linha, começando com 8): confere segmento, identificador de
  valor, os 4 DVs de bloco e o DV geral (módulo 10 ou 11 conforme o identificador), e extrai segmento, valor e
  empresa/órgão.
- **Conversão** linha digitável ⇄ código de barras, nos dois tipos.
- **Fator de vencimento** nos dois ciclos (antes e depois de 22/02/2025), com escolha do ciclo pela data mais
  próxima de uma data de referência (padrão: hoje).
- **Formatação** para exibição (`00190.00009 01234.567890 ...` e `82660000001-0 ...`).
- **Nome do banco** para os códigos mais comuns, conferidos na lista pública do Banco Central.
- Aceita entrada com pontos, espaços, hífens e quebras de linha; recusa letras e outros símbolos.
- `lerBoleto` **nunca lança erro** por boleto inválido: devolve `valido: false` e a lista de `erros`.
- CLI: `npx boleto-br "<linha ou código>"` com resumo em português ou `--json`.

## Instalação

```bash
npm install boleto-br
```

Requer Node.js 18 ou superior (ou qualquer navegador moderno com ES2022).

## Uso na linha de comando

```bash
npx boleto-br "03399.02827 03356.661243 57800.201014 8 20460000027371" --referencia 2003-05-01
```

```text
Boleto bancário (linha digitável) - VÁLIDO
  Banco:            033 - Banco Santander (Brasil) S.A.
  Moeda:            9 (real)
  Valor:            R$ 273,71
  Vencimento:       15/05/2003 (fator 2046)
  Linha digitável:  03399.02827 03356.661243 57800.201014 8 20460000027371
  Código de barras: 03398204600000273719028203356661245780020101
```

> O número acima é o **exemplo do manual de código de barras do Santander** (ver [Fontes](#fontes)). Sem
> `--referencia`, o mesmo fator 2046 é lido no ciclo atual e o vencimento vira 04/01/2028.

As aspas são opcionais: a linha pode ser colada com os espaços.

| Opção | Descrição |
| --- | --- |
| `--referencia AAAA-MM-DD` | Data usada para escolher o ciclo do fator de vencimento (padrão: hoje) |
| `--json` | Imprime o resultado completo de `lerBoleto` em JSON |
| `-h`, `--help` | Mostra a ajuda |

| Código de saída | Significado |
| --- | --- |
| `0` | Boleto válido |
| `1` | Boleto inválido (os problemas são listados) |
| `2` | Uso incorreto (sem entrada, opção desconhecida, data de referência inválida) |

## Uso como biblioteca

### Node.js

```ts
import { lerBoleto } from 'boleto-br';

const boleto = lerBoleto('03399.02827 03356.661243 57800.201014 8 20460000027371', {
  dataReferencia: '2003-05-01', // opcional; padrão: hoje
});

if (!boleto.valido) {
  console.error(boleto.erros); // ex.: ['Dígito verificador do campo 2 inválido: esperado 1, encontrado 3.', ...]
} else if (boleto.tipo === 'bancario') {
  boleto.banco;         // { codigo: '033', nome: 'Banco Santander (Brasil) S.A.' }
  boleto.valor;         // 273.71
  boleto.valorCentavos; // 27371
  boleto.vencimentoISO; // '2003-05-15'
  boleto.vencimento;    // Date 2003-05-15T00:00:00.000Z (meia-noite UTC)
  boleto.codigoBarras;  // '03398204600000273719028203356661245780020101'
}
```

Boleto de arrecadação (número fictício, gerado para este exemplo):

```ts
const conta = lerBoleto('82660000001-0 59900099202-5 61201000000-0 12345000000-5');
// {
//   tipo: 'arrecadacao', valido: true, erros: [],
//   segmento: { codigo: 2, descricao: 'Saneamento' },
//   identificadorValor: 6, modulo: 10, valorEfetivo: true,
//   valor: 159.9, valorCentavos: 15990, codigoEmpresa: '0099',
//   codigoBarras: '82660000001599000992026120100000012345000000', ...
// }
```

Outras funções:

```ts
import {
  validarBoleto, identificarTipo, identificarFormato, formatar, limpar,
  linhaDigitavelParaCodigoBarras, codigoBarrasParaLinhaDigitavel,
  fatorParaData, dataParaFator, nomeBanco,
} from 'boleto-br';

validarBoleto('03398204600000273719028203356661245780020101'); // true
identificarTipo('82660000001599000992026120100000012345000000'); // 'arrecadacao'
identificarFormato('03399.02827 03356.661243 57800.201014 8 20460000027371'); // 'linha-digitavel'
formatar('03398204600000273719028203356661245780020101');
// '03399.02827 03356.661243 57800.201014 8 20460000027371'
limpar('0339 9.02827');                                          // '0339902827'
linhaDigitavelParaCodigoBarras('03399.02827 03356.661243 57800.201014 8 20460000027371');
codigoBarrasParaLinhaDigitavel('03398204600000273719028203356661245780020101');
dataParaFator('2025-02-22');                                     // 1000
fatorParaData(1000, { dataReferencia: '2001-01-01' });           // Date 2000-07-03
fatorParaData(1000, { dataReferencia: '2025-03-01' });           // Date 2025-02-22
nomeBanco('341');                                                // 'Itaú Unibanco S.A.'
```

| Função | Retorno |
| --- | --- |
| `lerBoleto(entrada, { dataReferencia? })` | Resultado completo (`tipo`, `valido`, `erros`, `codigoBarras`, `linhaDigitavel`, `banco`, `valor`, `vencimento`, `segmento`...) |
| `validarBoleto(entrada)` | `boolean` |
| `identificarTipo(entrada)` | `'bancario'`, `'arrecadacao'` ou `null` (só estrutura, sem conferir DVs) |
| `identificarFormato(entrada)` | `'linha-digitavel'`, `'codigo-de-barras'` ou `null` |
| `formatar(entrada)` | Linha digitável formatada (aceita código de barras) |
| `limpar(entrada)` | Só os dígitos |
| `linhaDigitavelParaCodigoBarras` / `codigoBarrasParaLinhaDigitavel` | Conversões (lançam `ErroBoleto` se a entrada não tiver a estrutura esperada) |
| `fatorParaData(fator, { dataReferencia? })` / `dataParaFator(data)` | Fator de vencimento ⇄ data |
| `modulo10`, `modulo11Bancario`, `modulo11Arrecadacao` | Cálculo dos dígitos verificadores |
| `nomeBanco(codigo)`, `BANCOS`, `SEGMENTOS` | Tabelas de consulta |

Datas aceitas em `dataReferencia` e `dataParaFator`: `'AAAA-MM-DD'`, `'DD/MM/AAAA'` ou `Date`. As datas devolvidas
são sempre à meia-noite UTC (use `vencimentoISO` para evitar surpresas de fuso horário).

### Navegador

A biblioteca é ESM puro e não usa APIs do Node. Com um bundler (Vite, webpack, esbuild...) basta o `import`
acima. Sem bundler, via CDN:

```html
<script type="module">
  import { lerBoleto } from 'https://cdn.jsdelivr.net/npm/boleto-br/+esm';

  document.querySelector('#boleto').addEventListener('input', (evento) => {
    const boleto = lerBoleto(evento.target.value);
    document.querySelector('#resultado').textContent = boleto.valido
      ? `Válido: R$ ${boleto.valor?.toFixed(2)}`
      : boleto.erros.join(' ');
  });
</script>
```

## Anatomia da linha digitável

### Boleto bancário — 47 dígitos

```text
 AAABC.CCCCX DDDDD.DDDDDY EEEEE.EEEEEZ K UUUUVVVVVVVVVV
 └┬┘│└─┬──┘│ └────┬────┘│ └────┬────┘│ │ └┬─┘└───┬────┘
  │ │  │   │      │     │      │     │ │  │      └─ valor em centavos (10 dígitos; 0 = sem valor)
  │ │  │   │      │     │      │     │ │  └─ fator de vencimento (0000 = sem vencimento)
  │ │  │   │      │     │      │     │ └─ campo 4: DV geral do código de barras (módulo 11)
  │ │  │   │      │     │      │     └─ DV do campo 3 (módulo 10)
  │ │  │   │      │     │      └─ campo livre, posições 35-44
  │ │  │   │      │     └─ DV do campo 2 (módulo 10)
  │ │  │   │      └─ campo livre, posições 25-34
  │ │  │   └─ DV do campo 1 (módulo 10)
  │ │  └─ campo livre, posições 20-24 do código de barras
  │ └─ moeda (9 = real)
  └─ banco (código de compensação)
```

Código de barras (44 posições): `banco(3) moeda(1) DV(1) fator(4) valor(10) campo-livre(25)`.

O DV geral é o **módulo 11 bancário**: pesos 2 a 9 da direita para a esquerda sobre as 43 posições (sem o
próprio DV); `DV = 11 − resto`, e quando o resultado é 0, 10 ou 11 o DV é **1**.

### Boleto de arrecadação — 48 dígitos

```text
 8SIDVVVVVVV-a VVVVEEEELLL-b LLLLLLLLLLL-c LLLLLLLLLLL-d

 8        produto: 8 = arrecadação
 S        segmento
 I        identificador de valor: 6 ou 7 → módulo 10; 8 ou 9 → módulo 11
 D        DV geral do código de barras
 V (11)   valor em centavos (ou valor de referência, conforme o identificador)
 E (4)    empresa/órgão; no segmento 6, as posições 16-23 (EEEE + 4 primeiros L) são a raiz do CNPJ
 L        campo livre da empresa/órgão (vencimento, identificação do cliente...)
 a b c d  DV de cada bloco de 11 dígitos (mesmo módulo do DV geral)
```

O código de barras são os 4 blocos de 11 dígitos sem os DVs `a b c d`.

| Identificador | Módulo | Posições 5-15 |
| --- | --- | --- |
| `6` | 10 | valor efetivo em reais |
| `7` | 10 | valor de referência (quantidade, moeda indexada...) |
| `8` | 11 | valor efetivo em reais |
| `9` | 11 | valor de referência |

| Segmento | Descrição |
| --- | --- |
| `1` | Prefeituras |
| `2` | Saneamento |
| `3` | Energia elétrica e gás |
| `4` | Telecomunicações |
| `5` | Órgãos governamentais |
| `6` | Carnês e assemelhados ou demais (empresa identificada pelo CNPJ) |
| `7` | Multas de trânsito |
| `9` | Uso exclusivo do banco |

O **módulo 11 da arrecadação** é diferente do bancário: restos 0 e 1 dão DV **0**, resto 10 dá DV **1**, e os
demais, `11 − resto`. Quando o valor é de referência (7 ou 9), `lerBoleto` devolve `valor: null`.

## Fator de vencimento e o reinício de 22/02/2025

O fator de vencimento é o número de dias desde a data-base **07/10/1997**, em 4 dígitos. Ele chegou a **9999 em
21/02/2025** e, a partir de **22/02/2025, voltou para 1000** — a data-base passou a ser, na prática,
22/02/2025 menos 1000 dias. Os manuais dos bancos publicam a correlação:

| Data | Fator | Fonte |
| --- | --- | --- |
| 03/07/2000 | 1000 | Bradesco |
| 01/05/2002 | 1667 | Bradesco |
| 17/11/2010 | 4789 | Bradesco |
| 21/02/2025 | 9999 | Bradesco |
| **22/02/2025** | **1000** | Bradesco, Santander |
| 23/02/2025 | 1001 | Bradesco, Santander |
| 24/02/2025 | 1002 | Bradesco, Santander |

Fontes: [Santander — Código de Barras, v36 (abril/2025)](https://cms.santander.com.br/sites/WPS/documentos/arq-cobranca-barras-port-jul22/25-05-06_134319_codigo-de+barras-santander-abril-2025-v36-ptbr.pdf)
(que anuncia o retorno do fator para 1000 a partir de 22/02/2025) e
[Bradesco — Layout da Cobrança](https://banco.bradesco/assets/pessoajuridica/pdf/4008-524-0121-layout-cobranca-versao-portugues.pdf).
A definição do fator e do "0000 = sem vencimento" vem da
[Carta-Circular BCB 2.926/2000](https://www.bcb.gov.br/pre/normativos/c_circ/2000/pdf/c_circ_2926_v1_O.pdf).

### Como a ambiguidade é resolvida

Depois do reinício, cada fator de 1000 a 9999 corresponde a uma data em cada ciclo de 9000 dias (fator 1000 =
03/07/2000 **ou** 22/02/2025). O boleto não diz qual é. O `boleto-br` resolve assim:

1. Calcula os candidatos `07/10/1997 + fator + 9000 × k` (k = 0, 1, 2...).
2. Escolhe o candidato **mais próximo da data de referência** (`dataReferencia`, padrão: hoje). Isso dá uma
   janela de ±4500 dias (cerca de 12 anos para cada lado). Em caso de empate exato, vence o ciclo mais novo.
3. Fatores de 1 a 999 só existem no primeiro ciclo (1997–2000). Fator 0 = sem vencimento (`vencimento: null`).

Para boletos antigos (reimpressão, histórico, conciliação de anos passados), informe a data de referência — por
exemplo, a data de emissão ou a data do lançamento: `lerBoleto(linha, { dataReferencia: '2012-03-15' })`.

O segundo ciclo termina com o fator 9999 em 13/10/2049; a biblioteca supõe que em 14/10/2049 o fator volte de novo
para 1000, repetindo a regra de 2025.

## Validação

A suíte tem **165 testes** (Vitest) em `test/`:

- **Exemplos oficiais**: exemplos de módulo 10/11 e código de barras do leiaute FEBRABAN, código de barras do
  manual do Santander (DV 8), linha digitável do manual do Bradesco (DVs 2, 3, 5 e 7), tabelas de fator dos
  dois manuais.
- **Boletos gerados**: centenas de boletos fictícios (gerador com semente fixa e DVs calculados por uma
  implementação independente em `test/gerador.ts`), ida e volta linha ⇄ código, os dois ciclos do fator,
  todos os segmentos e identificadores, valores extremos.
- **Adulteração**: troca de cada dígito, em todas as posições e com todos os valores possíveis; o resultado é
  comparado com um cálculo independente.
- **Validação cruzada** com duas bibliotecas independentes do npm (só como devDependencies):
  [`@brazilian-utils/brazilian-utils`](https://www.npmjs.com/package/@brazilian-utils/brazilian-utils) e
  [`@mrmgomes/boleto-utils`](https://www.npmjs.com/package/@mrmgomes/boleto-utils). São gerados 1200 boletos
  bancários + 1200 de arrecadação, lidos nos dois formatos (4800 leituras), mais 1000 boletos adulterados:

| Comparação | brazilian-utils | @mrmgomes/boleto-utils |
| --- | --- | --- |
| Validade (4800 leituras) | 4800/4800 | 4591/4800 + 209 divergências previstas (1) |
| Valor | 4800/4800 | 4299/4591 + 292 divergências previstas (2) |
| Vencimento (2400 leituras bancárias) | 2130/2400 + 270 divergências previstas (3) | 2191/2191 (4) |
| Adulterados | 2000/2000 | 987/1000 + 13 divergências previstas (1) |

Todas as divergências são previstas exatamente pelo teste (nenhuma inesperada) e são diferenças das outras
bibliotecas em relação às normas:

1. A `@mrmgomes/boleto-utils` calcula o DV geral do **código de barras bancário** com a regra do módulo 11 da
   arrecadação (restos 0 e 1 → 0), em vez da regra bancária da Carta-Circular 2.926 (→ 1); por isso recusa cerca
   de 2 em cada 11 códigos de barras bancários corretos. Ela também não confere o DV geral na linha digitável
   bancária nem o código da moeda.
2. A `@mrmgomes/boleto-utils` descarta o primeiro dígito do valor quando o segundo é zero (R$ 50.049.828,32 vira
   R$ 49.828,32); só afeta valores acima de R$ 10 milhões.
3. A `brazilian-utils` prefere a janela de 3000 dias para trás e 5500 para frente; para vencimentos entre 3500
   e 4500 dias no passado ela escolhe o ciclo seguinte. Ela também devolve `null` para fatores de 1 a 999.
4. A `@mrmgomes/boleto-utils` devolve as duas datas possíveis (`vencimento` e `vencimentoComNovoFator2025`);
   o teste confere que a nossa é exatamente a do ciclo correto. A comparação vale para os códigos que ela aceita.

## Limitações

- O vencimento de boletos de **arrecadação** fica no campo livre, em formato definido por cada empresa/órgão,
  e não é interpretado.
- Boletos do código **988** (Situação 2 da Convenção da Cobrança FEBRABAN, para instituições identificadas pelo
  ISPB) são lidos com as regras gerais de DV, sem conferir a moeda e sem interpretar o leiaute específico.
- A linha digitável **abreviada** (campo 5 sem os zeros à esquerda) não é aceita: são exigidos 47 dígitos.
- Códigos de barras de 44 dígitos que começam com 8 são sempre tratados como arrecadação (o produto 8 é
  reservado a ela no leiaute FEBRABAN).
- A validação é **estrutural** (dígitos verificadores, moeda, segmento): não consulta o banco nem a CIP para
  saber se o boleto existe, foi pago ou está registrado.
- A tabela de nomes cobre só os bancos mais comuns; códigos ausentes têm `nome: null`, mas o boleto continua
  sendo validado normalmente.

## Fontes

| Regra | Fonte |
| --- | --- |
| Leiaute do código de barras e da linha bancária, moeda 9, módulo 11 bancário, fator 0000 | [Carta-Circular BCB 2.926/2000](https://www.bcb.gov.br/pre/normativos/c_circ/2000/pdf/c_circ_2926_v1_O.pdf) |
| Reinício do fator em 22/02/2025, exemplo de código de barras | [Santander — Código de Barras v36](https://cms.santander.com.br/sites/WPS/documentos/arq-cobranca-barras-port-jul22/25-05-06_134319_codigo-de+barras-santander-abril-2025-v36-ptbr.pdf) |
| Data-base e tabela do fator, exemplo de linha digitável | [Bradesco — Layout da Cobrança](https://banco.bradesco/assets/pessoajuridica/pdf/4008-524-0121-layout-cobranca-versao-portugues.pdf) |
| Arrecadação: segmentos, identificador de valor, módulos 10 e 11, exemplos | [FEBRABAN — Leiaute Código de Barras, versão 8](https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20-%20C%C3%B3digo%20de%20Barras%20-%20Vers%C3%A3o%208%20-%2011_05_2026.pdf) |
| Código 988 (Situação 2) | [FEBRABAN — Convenção da Cobrança](https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Conven%C3%A7%C3%A3o%20da%20Cobran%C3%A7a%20-%2005_02_2021_f.pdf) |
| Nomes dos bancos | [BCB — Participantes do STR (CSV)](https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv) |

## Desenvolvimento

```bash
npm install        # instala as dependências de desenvolvimento e compila (prepare)
npm test           # roda a suíte (Vitest)
npm run typecheck  # confere os tipos de src/ e test/
npm run build      # gera dist/ (JS + .d.ts)
```

A biblioteca roda em Node.js 18+, mas o Vitest 5 usado nos testes exige Node.js 22.12 ou superior.

Todos os números de boleto usados nos testes e neste README são exemplos de documentação oficial ou foram
gerados pelo próprio gerador de testes — nenhum é boleto real de alguém.

## Autor

**Kevym Luccas** — [Fantom Tecnologias](https://fantomstore.com.br/kevymluccas)

## Licença

[MIT](LICENSE)

# Life Investment

App de estudo económico pessoal: **Renda, Poupança, Gastos, Economia, Projeções e Investimentos**.
Feita como **PWA** (aplicação web instalável): a mesma app corre em Windows, macOS e Android, com
ecrã completo no PC e um layout simplificado (barra inferior) no telemóvel.

## Instalar
A app é publicada em HTTPS e instala-se a partir do browser:
Android → Chrome → ⋮ → *Instalar app*; PC/Mac → Chrome/Edge → ícone *Instalar* na barra de endereço.
No Android, a app aparece no menu **Partilhar**: partilhe uma fatura do Gmail/galeria → *LifeInvest*.

## Ligar a conta Google (Sheets + Drive)
O login é feito na página oficial da Google (OAuth). **A app nunca usa nem guarda a password.**
1. <https://console.cloud.google.com> → criar um projeto.
2. *APIs e serviços → Biblioteca*: ativar **Google Sheets API** e **Google Drive API**.
3. *Ecrã de consentimento OAuth*: tipo **Externo**, modo **Teste**, adicionar as contas Gmail autorizadas como *utilizadores de teste*.
4. *Credenciais → Criar → ID de cliente OAuth → Aplicação Web*. Em *Origens JavaScript autorizadas* adicione
   apenas o endereço HTTPS onde a app está publicada.
5. Coloque o Client ID em `config.js` (`GOOGLE_CLIENT_ID`).

A app cria no Drive a pasta **Life Investment** com a folha **Life Investment - Dados** (abas Renda, Gastos,
Poupanca, Apagados, Info) e a subpasta **Recibos** (fotos/PDF das faturas).

## Sincronização entre dispositivos
Vários dispositivos ligados à **mesma conta Google** partilham os dados. A app **junta** o que cada um regista
(cada registo guarda a hora da última alteração; os apagados ficam na aba *Apagados*), por isso nada se perde.
Sincroniza ao abrir a app, ao voltar a ela, 3 s depois de cada alteração e a cada N minutos (Definições).

## Verificação diária e atualizações
Uma vez por dia a app:
- procura no Drive o ficheiro `life-investment-version.json`. Para anunciar uma nova versão, coloque-o no Drive:
  ```json
  { "version": "0.2.0", "notes": "Novos gráficos", "url": "https://endereço-da-app-ou-download" }
  ```
- quando alojada online, o service worker descarrega automaticamente a nova versão dos ficheiros.

## Reconhecimento de faturas
- **Fotos** → OCR no próprio dispositivo (Tesseract.js, português + inglês). A 1.ª vez descarrega ~10 MB.
- **PDF** → texto extraído com pdf.js (PDF digitalizado → OCR).
- **Nota livre** → uma despesa por linha: `Pingo Doce 54,30`, `Luz EDP 62,10 em 05/11/2026`, `Farmácia 12,40 ontem`.
- O valor total, a data, o comerciante, os artigos e a categoria são detetados e mostrados para confirmação.
  Se mudar a categoria, a app memoriza esse comerciante.
- Os artigos dos recibos alimentam o **Estudo de preços e inflação** (separador Economia).

## Investimentos
- Ações, mercados, matérias-primas e criptomoedas (Apple, Tesla, Google e outras que adicionar com ＋) — cotações do **Google Finance** (criptomoedas: **Binance**, atualizadas a cada 5 min), obtidas através do Google Sheet da conta ligada (aba "Cotacoes"); toque num ativo para ver o gráfico de desempenho.
- **Tesouro Selic** — taxa Selic mensal do Banco Central do Brasil (sem chave).
- **Anthropic** não está cotada em bolsa → simulação com taxa estimada introduzida manualmente.
- Cálculo: rendimento médio dos 6 bimestres dos últimos 12 meses, aplicado a 6 bimestres (1 ano).
  Simulação educativa, não é aconselhamento financeiro.

## Estrutura
```
index.html, config.js, manifest.webmanifest, sw.js, css/styles.css, icons/
js/app.js        navegação e mês ativo        js/store.js      dados locais e cálculos
js/parser.js     reconhecimento de texto      js/categories.js categorias e palavras-chave
js/ocr.js        OCR de fotos/PDF             js/google.js     Sheets, Drive, login
js/updates.js    verificação diária           js/invest.js     dados de mercado
js/views/*.js    um ficheiro por separador
```

## Próximos passos possíveis
- Empacotar como app nativa: **Capacitor** (Android/Play Store) e **Tauri/Electron** (instaladores Windows/macOS) — requer Node.js.
- IA (ex.: Claude com visão) para ler faturas difíceis com mais precisão.
- Importar faturas diretamente do Gmail.

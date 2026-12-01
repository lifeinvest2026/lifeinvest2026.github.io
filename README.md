# Life Investment

App de estudo económico pessoal: **Renda, Poupança, Gastos, Economia, Projeções e Investimentos**.
Feita como **PWA** (aplicação web instalável): a mesma app corre em Windows, macOS e Android, com
ecrã completo no PC e um layout simplificado (barra inferior) no telemóvel.

## Executar no PC

```powershell
cd C:\Users\eduar\Documents\Claude\Life_Investing_APP
py -m http.server 5173 --bind 127.0.0.1
```
Abra <http://localhost:5173>. No Chrome/Edge clique no ícone **Instalar** da barra de endereço para ter uma app própria.

## Instalar no telemóvel Android e no Mac
A app tem de estar alojada em **HTTPS** (ex.: GitHub Pages, Netlify ou Firebase Hosting — gratuitos).
Depois: Android → Chrome → ⋮ → *Instalar app*; Mac → Chrome/Edge → *Instalar* (ou Safari → *Adicionar ao Dock*).
No Android, a app aparece no menu **Partilhar**: partilhe uma fatura do Gmail/galeria → *Life Investment*.

## Ligar a conta Google (Sheets + Drive)
O login é feito na página oficial da Google (OAuth). **A app nunca usa nem guarda a password.**
1. <https://console.cloud.google.com> → criar projeto *Life Investment*.
2. *APIs e serviços → Biblioteca*: ativar **Google Sheets API** e **Google Drive API**.
3. *Ecrã de consentimento OAuth*: tipo **Externo**, modo **Teste**, adicionar a sua conta Gmail como *utilizador de teste*.
4. *Credenciais → Criar → ID de cliente OAuth → Aplicação Web*. Em *Origens JavaScript autorizadas* adicione
   `http://localhost:5173` (e o endereço HTTPS onde alojar a app).
5. Copie o Client ID para `config.js` (`GOOGLE_CLIENT_ID`) ou cole-o em **Definições** na app → *Ligar Google*.

A app cria no Drive a pasta **Life Investment** com a folha **Life Investment - Dados** (abas Renda, Gastos,
Poupanca, Info) e a subpasta **Recibos** (fotos/PDF das faturas).

## Verificação diária e atualizações
Uma vez por dia (ao abrir a app ou a cada hora aberta) a app:
- sincroniza os dados com o Google Sheets (o lado alterado mais recentemente ganha; envia alterações 5 s depois de cada edição);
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
- Ações (Apple, Tesla, Google e outras que adicionar) — cotações mensais da **Alpha Vantage** (chave gratuita em Definições).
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

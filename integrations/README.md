# Confirmação de presença e mensagens

Planilha: "Casamento Thamires & José Pedro — Confirmações e mensagens" (Google Drive de jpmsantos921@gmail.com),
abas Presenças e Mensagens.

1. Na planilha, abra Extensões > Apps Script, apague o conteúdo e cole GoogleAppsScript.gs. Salve.
2. Implantar > Nova implantação > tipo "App da Web". Executar como: Eu. Quem pode acessar: Qualquer pessoa. Implantar e autorizar.
3. Copie o "URL do app da Web" (termina em /exec) para sheetsEndpoint em config.js.
4. Teste um envio de presença e um de mensagem no site e confira as linhas nas abas.

Ao alterar o script depois, use Implantar > Gerenciar implantações > editar > Nova versão, para manter o mesmo endereço.
O site só mostra sucesso quando recebe {ok:true} do script.

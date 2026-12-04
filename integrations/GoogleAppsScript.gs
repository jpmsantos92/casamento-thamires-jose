// Planilha "Casamento Thamires & José Pedro — Confirmações e mensagens".
// Colar em Extensões > Apps Script da própria planilha e implantar como "App da Web":
// Executar como: Eu | Quem pode acessar: Qualquer pessoa.

function doGet() {
  // Só para testar se o endereço está no ar (abra o link /exec no navegador).
  return json({ ok: true, status: 'online' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var data = JSON.parse(e.postData.contents);
    if (['rsvp', 'message'].indexOf(data.type) < 0) throw new Error('Tipo inválido');
    var row, title;
    if (data.type === 'rsvp') {
      if (!Array.isArray(data.names) || !data.names.length || !String(data.names[0]).trim() || !data.phone) throw new Error('Campos obrigatórios');
      title = 'Presenças';
      row = [new Date(), clean(data.names[0], 150), clean(data.names[1], 150), clean(data.names.slice(2).join(' | '), 3000), clean(data.phone, 22)];
    } else {
      if (!String(data.name || '').trim() || !String(data.message || '').trim()) throw new Error('Campos obrigatórios');
      title = 'Mensagens';
      row = [new Date(), clean(data.name, 150), clean(data.message, 3000)];
    }
    lock.waitLock(15000);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(title);
    if (!sheet) throw new Error('Aba não encontrada: ' + title);
    sheet.appendRow(row);
    return json({ ok: true });
  } catch (error) {
    return json({ ok: false, error: 'Não foi possível salvar.' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

// Texto limpo e sem risco de virar fórmula na planilha (telefone com + continua como texto).
function clean(value, limit) {
  var text = String(value || '').trim().slice(0, limit);
  return /^[=+@-]/.test(text) ? "'" + text : text;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

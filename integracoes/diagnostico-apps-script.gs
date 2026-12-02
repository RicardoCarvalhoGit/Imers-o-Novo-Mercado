/**
 * Recebe os envios do Diagnóstico do Custo Invisível.
 *
 * O site manda duas coisas para cá:
 *   1. "cadastro"    – quando a pessoa preenche nome/WhatsApp/e-mail ANTES do diagnóstico. Cria uma linha.
 *   2. "diagnostico" – quando ela termina e clica em "Solicitar análise do Moysés". Completa a MESMA linha
 *                      e dispara um e-mail de aviso.
 * Quem se cadastrou e não terminou fica com a etapa "Só cadastro" (bom para chamar no WhatsApp também).
 *
 * COMO INSTALAR (uma vez só, logado na conta Google que vai guardar os leads):
 *  1. Crie uma Planilha Google nova (ex.: "Diagnósticos - Novo Mercado").
 *  2. Menu Extensões > Apps Script. Apague o que estiver lá e cole este arquivo inteiro.
 *  3. Troque EMAIL_AVISO abaixo pelo e-mail que deve receber os avisos (pode pôr vários, separados por vírgula).
 *     Salve (ícone de disquete).
 *  4. Clique em Implantar > Nova implantação > engrenagem > "App da Web".
 *       Executar como: Eu
 *       Quem pode acessar: Qualquer pessoa
 *     Clique em Implantar e autorize o acesso quando o Google pedir
 *     (se aparecer "O Google não verificou este app": Avançado > Acessar ... (não seguro)).
 *  5. Copie a URL que termina em /exec e cole em ENDPOINT no arquivo diagnostico/index.html.
 *
 * Se editar este script depois, use Implantar > Gerenciar implantações > lápis > Versão: "Nova versão"
 * (assim a URL continua a mesma).
 */

const EMAIL_AVISO = "COLOQUE_O_EMAIL_AQUI";
const ABA = "Diagnósticos";
// Só preencha se criou o script direto em script.google.com (fora da planilha):
// é o trecho da URL da planilha entre /d/ e /edit.
const PLANILHA_ID = "";

function planilha() {
  return PLANILHA_ID ? SpreadsheetApp.openById(PLANILHA_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

const COLUNAS = [
  ["id", "ID"],
  ["cadastro_em", "Cadastro em"],
  ["diagnostico_em", "Diagnóstico em"],
  ["etapa", "Etapa"],
  ["status", "Status (uso interno)"],
  ["nome", "Nome"],
  ["telefone", "WhatsApp"],
  ["whatsapp_link", "Abrir conversa"],
  ["email", "E-mail"],
  ["empresa", "Empresa"],
  ["area", "Área de atuação"],
  ["dificuldade", "Maior dificuldade"],
  ["nivel", "Nível"],
  ["total_ano", "Custo dos gargalos/ano (R$)"],
  ["pct_faturamento", "% do faturamento"],
  ["pct_lucro", "% do lucro"],
  ["maior_gargalo", "Maior gargalo"],
  ["faturamento_mes", "Faturamento/mês (R$)"],
  ["margem_pct", "Margem (%)"],
  ["funcionarios", "Funcionários"],
  ["salario_medio", "Salário médio (R$)"],
  ["custo_retrabalho", "Retrabalho (R$/ano)"],
  ["custo_turnover", "Turnover (R$/ano)"],
  ["custo_venda_perdida", "Venda perdida (R$/ano)"],
  ["custo_perda_operacional", "Perda operacional (R$/ano)"],
  ["custo_baixa_produtividade", "Baixa produtividade (R$/ano)"],
  ["custo_decisao_tardia", "Decisão tardia (R$/ano)"],
  ["resumo", "Resumo completo"],
  ["origem", "Página de origem"],
];
const ETAPA_FINAL = "Diagnóstico enviado";

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.site) return resposta({ ok: true }); // robô preencheu o campo escondido
    if (!d.id) d.id = Utilities.getUuid();

    const agora = new Date();
    const ehDiagnostico = d.tipo === "diagnostico";
    if (ehDiagnostico) { d.diagnostico_em = agora; d.etapa = ETAPA_FINAL; }
    else { d.cadastro_em = agora; d.etapa = "Só cadastro"; }
    d.whatsapp_link = linkWhats(d.telefone);

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sh = aba();
      const linha = acharLinha(sh, d.id);
      if (linha) {
        const atual = sh.getRange(linha, 1, 1, COLUNAS.length).getValues()[0];
        const nova = COLUNAS.map(([k], i) => {
          if (k === "etapa" && atual[i] === ETAPA_FINAL) return ETAPA_FINAL;
          if (k === "cadastro_em" && atual[i]) return atual[i];
          if (k === "status" && atual[i]) return limpar(atual[i]);
          const v = d[k];
          return v === undefined || v === null || v === "" ? limpar(atual[i]) : limpar(v);
        });
        sh.getRange(linha, 1, 1, nova.length).setValues([nova]);
      } else {
        if (!d.cadastro_em) d.cadastro_em = agora;
        d.status = "Novo";
        sh.appendRow(COLUNAS.map(([k]) => limpar(d[k])));
      }
    } finally {
      lock.releaseLock();
    }

    if (ehDiagnostico && EMAIL_AVISO && EMAIL_AVISO.indexOf("@") > 0) {
      const total = Number(d.total_ano || 0).toLocaleString("pt-BR");
      MailApp.sendEmail({
        to: EMAIL_AVISO,
        replyTo: d.email || undefined,
        subject: "Novo diagnóstico: " + (d.empresa || d.nome) + " · " + d.nivel + " · R$ " + total + "/ano",
        body: (d.resumo || "") + "\n\nWhatsApp: " + d.whatsapp_link + "\nPlanilha: " + planilha().getUrl(),
      });
    }
    return resposta({ ok: true });
  } catch (err) {
    return resposta({ ok: false, erro: String(err) });
  }
}

function doGet() {
  return resposta({ ok: true, servico: "diagnostico" });
}

function aba() {
  const ss = planilha();
  let sh = ss.getSheetByName(ABA);
  if (!sh) {
    sh = ss.insertSheet(ABA);
    sh.appendRow(COLUNAS.map(([, titulo]) => titulo));
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, COLUNAS.length).setFontWeight("bold");
  }
  return sh;
}

function acharLinha(sh, id) {
  const ultima = sh.getLastRow();
  if (ultima < 2) return 0;
  const cel = sh.getRange(2, 1, ultima - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return cel ? cel.getRow() : 0;
}

function linkWhats(tel) {
  let n = String(tel || "").replace(/\D/g, "");
  if (!n) return "";
  if (n.length <= 11) n = "55" + n;
  return "https://wa.me/" + n;
}

// Evita que um texto começando com "=" vire fórmula na planilha.
function limpar(v) {
  if (v == null) return "";
  if (typeof v === "string") {
    v = v.slice(0, 5000);
    if (/^[=+\-@]/.test(v)) v = "'" + v;
  }
  return v;
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

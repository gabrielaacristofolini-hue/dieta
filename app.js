// Lê um CSV simples (aceita campos entre aspas com vírgula dentro).
function lerCSV(texto) {
  const linhas = [];
  let campo = "", linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ",") { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo); campo = "";
      if (linha.some(v => v.trim() !== "")) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo);
  if (linha.some(v => v.trim() !== "")) linhas.push(linha);
  const cab = linhas.shift().map(s => s.trim());
  return linhas.map(l => Object.fromEntries(cab.map((k, i) => [k, (l[i] || "").trim()])));
}

async function baixar(arquivo) {
  // ?v= evita cache: o que for enviado ao GitHub aparece assim que o Pages publicar.
  const r = await fetch(arquivo + "?v=" + Date.now(), { cache: "no-store" });
  if (!r.ok) return [];
  return lerCSV(await r.text());
}

const num = v => parseFloat(String(v).replace(",", ".")) || 0;
const fmt = v => Math.round(v).toLocaleString("pt-BR");
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const nomeMes = m => { const [a, mm] = m.split("-"); return MESES[+mm - 1] + "/" + a; };
const nomeDia = d => { const [a, m, dd] = d.split("-"); const dt = new Date(+a, +m - 1, +dd); return dd + "/" + m + " (" + SEMANA[dt.getDay()] + ")"; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let gasto = 0;      // gasto diário estimado (kcal), de dados/perfil.csv
let meta = {};      // metas diárias: kcal, prot, carb, gord
let dias = {};      // "AAAA-MM-DD" -> { itens, kcal, prot, carb, gord, treino, cardio, obs }

// Gasto e metas vêm de dados/perfil.csv. Valor sem número (ex.: "pendente") aparece como "a preencher".
const PENDENTE = '<span class="pendente">a preencher</span>';
function lerPerfil(linhas) {
  const p = Object.fromEntries(linhas.map(l => [l.chave, num(l.valor)]));
  gasto = p.gasto_kcal || 0;
  meta = { kcal: p.meta_kcal, prot: p.meta_prot, carb: p.meta_carb, gord: p.meta_gord };
  const ou = (v, texto) => v ? `<b>${texto(v)}</b>` : PENDENTE;
  const metros = v => (v / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + " m";
  document.getElementById("perfil").innerHTML = [
    "Peso " + ou(p.peso_kg, v => v.toLocaleString("pt-BR") + " kg"),
    "Altura " + ou(p.altura_cm, metros),
    "Idade " + ou(p.idade, v => fmt(v) + " anos"),
    "Gasto estimado " + ou(gasto, v => fmt(v) + " kcal/dia"),
    "Meta " + ou(meta.kcal, v => fmt(v) + " kcal") + (gasto && meta.kcal ? ` (déficit de ${fmt(gasto - meta.kcal)})` : "")
  ].join(" · ");
}

// Títulos das colunas de kcal, saldo e macros, com a meta embaixo de cada um.
function cabecalhoMetas(sufixo) {
  const th = (nome, v, texto) => `<th>${nome}<br><small>${v ? texto + " " + fmt(v) : PENDENTE}</small></th>`;
  return th("kcal" + sufixo, meta.kcal, "até")
    + th("Saldo" + sufixo, gasto && meta.kcal && meta.kcal - gasto, "meta")
    + th("Prot" + sufixo + " (g)", meta.prot, "mín.")
    + th("Carb" + sufixo + " (g)", meta.carb, "até")
    + th("Gord" + sufixo + " (g)", meta.gord, "até");
}

// Pinta o valor conforme a meta: proteína fica verde quando atinge; o resto fica vermelho quando passa.
function vs(v, chave) {
  const m = meta[chave];
  let cls = "";
  if (m) cls = chave === "prot" ? (v >= m ? "deficit" : "") : (v > m ? "excesso" : "");
  return cls ? `<span class="${cls}">${fmt(v)}</span>` : fmt(v);
}

// Consumo menos gasto: negativo (verde) é déficit, positivo (vermelho) é excesso.
function saldo(kcal) {
  if (!gasto) return '<span class="vazio">—</span>';
  const s = kcal - gasto;
  return `<span class="${s <= 0 ? "deficit" : "excesso"}">${s > 0 ? "+" : ""}${fmt(s)}</span>`;
}
let modo = "dia";
const abertos = new Set();

function dia(d) {
  return dias[d] || (dias[d] = { itens: [], kcal: 0, prot: 0, carb: 0, gord: 0, treino: "", cardio: 0, obs: "" });
}

function montar(refeicoes, registros) {
  dias = {};
  for (const r of refeicoes) {
    if (!r.data) continue;
    const d = dia(r.data);
    d.itens.push(r);
    d.kcal += num(r.kcal); d.prot += num(r.prot); d.carb += num(r.carb); d.gord += num(r.gord);
  }
  for (const r of registros) {
    if (!r.data) continue;
    const d = dia(r.data);
    d.treino = r.treino || d.treino;
    d.cardio += num(r.cardio_min);
    d.obs = [d.obs, r.obs].filter(Boolean).join(" · ");
  }
  const meses = [...new Set(Object.keys(dias).map(d => d.slice(0, 7)))].sort().reverse();
  const sel = document.getElementById("filtro-mes");
  const atual = sel.value;
  sel.innerHTML = '<option value="">Todos os meses</option>' + meses.map(m => `<option value="${m}">${nomeMes(m)}</option>`).join("");
  sel.value = meses.includes(atual) ? atual : (meses[0] || "");
}

function tabelaDias() {
  const filtro = document.getElementById("filtro-mes").value;
  const lista = Object.keys(dias).filter(d => !filtro || d.startsWith(filtro)).sort().reverse();
  let h = `<table><tr><th>Dia</th>${cabecalhoMetas("")}<th class='txt'>Treino</th><th>Cardio</th><th class='txt'>Obs</th></tr>`;
  if (!lista.length) return h + '<tr><td colspan="9" class="vazio">Nenhum registro ainda.</td></tr></table>';
  const t = { kcal: 0, prot: 0, carb: 0, gord: 0, treinos: 0 };
  for (const k of lista) {
    const d = dias[k];
    t.kcal += d.kcal; t.prot += d.prot; t.carb += d.carb; t.gord += d.gord;
    if (d.treino) t.treinos++;
    const seta = d.itens.length ? (abertos.has(k) ? "▾ " : "▸ ") : "";
    h += `<tr class="dia" data-dia="${k}"><td>${seta}${nomeDia(k)}</td><td>${vs(d.kcal, "kcal")}</td><td>${saldo(d.kcal)}</td><td>${vs(d.prot, "prot")}</td><td>${vs(d.carb, "carb")}</td><td>${vs(d.gord, "gord")}</td>`
      + `<td class="txt">${esc(d.treino) || '<span class="vazio">—</span>'}</td><td>${d.cardio ? fmt(d.cardio) + " min" : '<span class="vazio">—</span>'}</td><td class="obs">${esc(d.obs)}</td></tr>`;
    if (abertos.has(k)) {
      for (const i of d.itens) {
        h += `<tr class="item"><td>${esc(i.refeicao)}: ${esc(i.alimento)}${i.qtd_g ? " · " + esc(i.qtd_g) + " g" : ""}</td><td>${fmt(num(i.kcal))}</td><td></td><td>${fmt(num(i.prot))}</td><td>${fmt(num(i.carb))}</td><td>${fmt(num(i.gord))}</td><td colspan="3"></td></tr>`;
      }
    }
  }
  const n = lista.length;
  h += `<tr class="total"><td>Média (${n} dia${n > 1 ? "s" : ""})</td><td>${vs(t.kcal / n, "kcal")}</td><td>${saldo(t.kcal / n)}</td><td>${vs(t.prot / n, "prot")}</td><td>${vs(t.carb / n, "carb")}</td><td>${vs(t.gord / n, "gord")}</td><td class="txt">${t.treinos} treino${t.treinos === 1 ? "" : "s"}</td><td colspan="2"></td></tr>`;
  return h + "</table>";
}

function tabelaMeses() {
  const meses = {};
  for (const [k, d] of Object.entries(dias)) {
    const m = meses[k.slice(0, 7)] || (meses[k.slice(0, 7)] = { dias: 0, kcal: 0, prot: 0, carb: 0, gord: 0, treinos: 0, cardio: 0 });
    m.dias++; m.kcal += d.kcal; m.prot += d.prot; m.carb += d.carb; m.gord += d.gord; m.cardio += d.cardio;
    if (d.treino) m.treinos++;
  }
  const lista = Object.keys(meses).sort().reverse();
  let h = `<table><tr><th>Mês</th><th>Dias</th><th>kcal total</th>${cabecalhoMetas("/dia")}<th>Treinos</th><th>Cardio</th></tr>`;
  if (!lista.length) return h + '<tr><td colspan="10" class="vazio">Nenhum registro ainda.</td></tr></table>';
  for (const k of lista) {
    const m = meses[k];
    h += `<tr><td>${nomeMes(k)}</td><td>${m.dias}</td><td>${fmt(m.kcal)}</td><td>${vs(m.kcal / m.dias, "kcal")}</td><td>${saldo(m.kcal / m.dias)}</td><td>${vs(m.prot / m.dias, "prot")}</td><td>${vs(m.carb / m.dias, "carb")}</td><td>${vs(m.gord / m.dias, "gord")}</td><td>${m.treinos}</td><td>${m.cardio ? fmt(m.cardio) + " min" : "—"}</td></tr>`;
  }
  return h + "</table>";
}

function desenhar() {
  document.getElementById("bt-dia").classList.toggle("ativo", modo === "dia");
  document.getElementById("bt-mes").classList.toggle("ativo", modo === "mes");
  document.getElementById("filtro-mes").style.display = modo === "dia" ? "" : "none";
  document.getElementById("saida").innerHTML = modo === "dia" ? tabelaDias() : tabelaMeses();
}

document.getElementById("bt-dia").onclick = () => { modo = "dia"; desenhar(); };
document.getElementById("bt-mes").onclick = () => { modo = "mes"; desenhar(); };
document.getElementById("filtro-mes").onchange = desenhar;
document.getElementById("saida").onclick = e => {
  const tr = e.target.closest("tr.dia");
  if (!tr) return;
  const k = tr.dataset.dia;
  abertos.has(k) ? abertos.delete(k) : abertos.add(k);
  desenhar();
};

async function carregar() {
  try {
    const [refeicoes, registros, perfil] = await Promise.all([baixar("dados/refeicoes.csv"), baixar("dados/dias.csv"), baixar("dados/perfil.csv")]);
    lerPerfil(perfil);
    montar(refeicoes, registros);
    desenhar();
    document.getElementById("info").textContent = "Dados lidos às " + new Date().toLocaleTimeString("pt-BR") + ". Clique num dia para ver o que foi comido.";
  } catch (e) {
    document.getElementById("saida").textContent = "Não consegui ler os dados: " + e.message;
  }
}
carregar();
// Ao voltar para a aba, busca os dados de novo.
document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar(); });

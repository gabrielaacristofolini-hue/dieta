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

const $ = id => document.getElementById(id);
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const CAMPOS = ["kcal", "prot", "carb", "gord"];

let gasto = 0;      // gasto diário estimado (kcal), de dados/perfil.csv
let meta = {};      // metas diárias: kcal, prot, carb, gord
let dias = {};      // "AAAA-MM-DD" -> { itens, kcal, prot, carb, gord, obs }
let hoje = iso(new Date());
const abertos = new Set();

// Cor do dia: verde até a meta, amarelo até o gasto, vermelho acima do gasto.
// Sem cor: dia de hoje ainda dentro da meta, ou dia com menos da metade da meta (faltou lançar).
function cor(kcal, data) {
  if (!meta.kcal || !gasto) return "";
  if (kcal > gasto) return "vermelho";
  if (kcal > meta.kcal) return "amarelo";
  return data >= hoje || kcal < meta.kcal / 2 ? "" : "verde";
}

const PENDENTE = '<span class="pendente">a preencher</span>';
// Valor sem número no perfil.csv (ex.: "pendente") aparece como "a preencher".
function lerPerfil(linhas) {
  const p = Object.fromEntries(linhas.map(l => [l.chave, num(l.valor)]));
  gasto = p.gasto_kcal || 0;
  meta = { kcal: p.meta_kcal, prot: p.meta_prot, carb: p.meta_carb, gord: p.meta_gord };
  const campo = (nome, v, texto) => `<span>${nome} ${v ? `<b>${texto(v)}</b>` : PENDENTE}</span>`;
  $("perfil").innerHTML =
    campo("Peso", p.peso_kg, v => v.toLocaleString("pt-BR") + " kg")
    + campo("Altura", p.altura_cm, v => (v / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + " m")
    + campo("Idade", p.idade, v => fmt(v) + " anos")
    + campo("Gasto estimado", gasto, v => fmt(v) + " kcal/dia")
    + campo("Déficit planejado", gasto && meta.kcal && gasto - meta.kcal, v => fmt(v) + " kcal/dia");
}

function dia(d) {
  return dias[d] || (dias[d] = { itens: [], kcal: 0, prot: 0, carb: 0, gord: 0, obs: "" });
}

function montar(refeicoes, registros) {
  dias = {};
  for (const r of refeicoes) {
    if (!r.data) continue;
    const d = dia(r.data);
    d.itens.push(r);
    for (const c of CAMPOS) d[c] += num(r[c]);
  }
  for (const r of registros) {
    if (r.data) dia(r.data).obs = [dia(r.data).obs, r.obs].filter(Boolean).join(" · ");
  }
}

const trilho = (v, total, c) => `<div class="trilho"><i class="${c}" style="width:${total ? Math.min(100, v / total * 100) : 0}%"></i></div>`;

function desenharHoje() {
  const d = dias[hoje] || { kcal: 0, prot: 0, carb: 0, gord: 0 };
  $("hoje-data").textContent = nomeDia(hoje);
  $("hoje").innerHTML = [["Calorias", "kcal", "kcal"], ["Proteína", "prot", "g"], ["Carboidrato", "carb", "g"], ["Gordura", "gord", "g"]].map(([nome, c, un]) => {
    const v = d[c], m = meta[c], falta = m - v;
    const pinta = c === "kcal" ? cor(v, hoje) : c === "prot" ? (v >= m ? "verde" : "") : (v > m ? "vermelho" : "");
    const nota = !m ? "Meta a preencher"
      : c === "prot" ? (falta > 0 ? `Faltam ${fmt(falta)} g` : "Meta batida")
      : falta >= 0 ? `Ainda cabem ${fmt(falta)} ${un}` : `${fmt(-falta)} ${un} acima da meta`;
    const alvo = m ? `${c === "prot" ? "de no mínimo" : "de até"} ${fmt(m)} ${un}` : un;
    return `<div class="cartao medida"><div>${nome}</div><div class="valor">${fmt(v)} <small>${alvo}</small></div>${trilho(v, m, pinta)}<small>${nota}</small></div>`;
  }).join("");
}

const saldo = kcal => !gasto ? "—" : (kcal > gasto ? "+" : "") + fmt(kcal - gasto);
const celulas = (d, c) => `<td${c ? ` class="${c}"` : ""}>${fmt(d.kcal)}</td><td>${saldo(d.kcal)}</td><td>${fmt(d.prot)}</td><td>${fmt(d.carb)}</td><td>${fmt(d.gord)}</td>`;

// Média do mês, só com dias encerrados e com lançamento completo.
function linhaMes(mes, lista) {
  const ok = lista.filter(k => k < hoje && cor(dias[k].kcal, k));
  if (!ok.length) return `<tr class="mes"><td>${nomeMes(mes)}</td><td colspan="5"></td></tr>`;
  const m = {};
  for (const c of CAMPOS) m[c] = ok.reduce((s, k) => s + dias[k][c], 0) / ok.length;
  return `<tr class="mes"><td>${nomeMes(mes)} · média de ${ok.length} dia${ok.length > 1 ? "s" : ""}</td>${celulas(m, cor(m.kcal, ""))}</tr>`;
}

function desenharPlanilha() {
  const th = (nome, v, texto) => `<th>${nome}${v ? `<br><small>${texto} ${fmt(v)}</small>` : ""}</th>`;
  let h = "<table><tr><th>Dia</th>" + th("kcal", meta.kcal, "até") + th("Saldo", gasto && meta.kcal && meta.kcal - gasto, "meta")
    + th("Prot (g)", meta.prot, "mín.") + th("Carb (g)", meta.carb, "até") + th("Gord (g)", meta.gord, "até") + "</tr>";
  const todos = Object.keys(dias).sort().reverse();
  if (!todos.length) h += '<tr><td colspan="6">Nenhum registro ainda.</td></tr>';
  for (const mes of [...new Set(todos.map(d => d.slice(0, 7)))]) {
    const lista = todos.filter(d => d.startsWith(mes));
    h += linhaMes(mes, lista);
    for (const k of lista) {
      const d = dias[k], aberto = abertos.has(k), c = cor(d.kcal, k);
      h += `<tr class="dia" data-dia="${k}"><td><button class="abrir" aria-expanded="${aberto}">${nomeDia(k)}</button></td>${celulas(d, c)}</tr>`;
      if (!aberto) continue;
      for (const i of d.itens) {
        const qtd = i.qtd_g && !/ ml\)/.test(i.alimento) ? ` · ${esc(i.qtd_g)} g` : "";
        h += `<tr class="item"><td>${esc(i.refeicao)}: ${esc(i.alimento)}${qtd}</td><td>${fmt(num(i.kcal))}</td><td></td><td>${fmt(num(i.prot))}</td><td>${fmt(num(i.carb))}</td><td>${fmt(num(i.gord))}</td></tr>`;
      }
      if (d.obs) h += `<tr class="item"><td colspan="6">Obs.: ${esc(d.obs)}</td></tr>`;
    }
  }
  $("planilha").innerHTML = h + "</table>";
}

$("planilha").onclick = e => {
  const tr = e.target.closest("tr.dia");
  if (!tr) return;
  const k = tr.dataset.dia;
  abertos.has(k) ? abertos.delete(k) : abertos.add(k);
  desenharPlanilha();
  document.querySelector(`tr[data-dia="${k}"] .abrir`).focus({ preventScroll: true });
};

async function carregar() {
  try {
    hoje = iso(new Date());
    const [refeicoes, registros, perfil] = await Promise.all([baixar("dados/refeicoes.csv"), baixar("dados/dias.csv"), baixar("dados/perfil.csv")]);
    lerPerfil(perfil);
    montar(refeicoes, registros);
    desenharHoje();
    desenharPlanilha();
    $("info").textContent = "Clique num dia para ver o que foi comido.";
  } catch (e) {
    $("info").textContent = "Não consegui ler os dados: " + e.message;
  }
}
carregar();
// Ao voltar para a aba, busca os dados de novo.
document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar(); });

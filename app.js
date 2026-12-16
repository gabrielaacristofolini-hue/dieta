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

let gasto = 0;      // gasto diário estimado (kcal), de dados/perfil.csv
let meta = {};      // metas diárias: kcal, prot, carb, gord
let dias = {};      // "AAAA-MM-DD" -> { itens, kcal, prot, carb, gord, obs }
let hoje = iso(new Date());
const abertos = new Set([hoje]);

// Regra das cores. O dia só recebe nota depois de terminar (ou se já passou da meta).
const ESTADOS = {
  verde: "No déficit", amarelo: "Quase passou", vermelho: "Passou",
  andamento: "Em andamento", incompleto: "Incompleto"
};
function estado(kcal, data) {
  if (!meta.kcal || !gasto) return "incompleto";
  if (kcal > gasto) return "vermelho";
  if (kcal > meta.kcal) return "amarelo";
  if (data && data >= hoje) return "andamento";
  return kcal < meta.kcal / 2 ? "incompleto" : "verde";   // menos da metade da meta: faltou lançar ou comeu pouco demais
}
const fechado = data => data < hoje;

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
    for (const c of ["kcal", "prot", "carb", "gord"]) d[c] += num(r[c]);
  }
  for (const r of registros) {
    if (r.data) dia(r.data).obs = [dia(r.data).obs, r.obs].filter(Boolean).join(" · ");
  }
  const meses = [...new Set([hoje, ...Object.keys(dias)].map(d => d.slice(0, 7)))].sort().reverse();
  const atual = $("filtro-mes").value;
  $("filtro-mes").innerHTML = meses.map(m => `<option value="${m}">${nomeMes(m)}</option>`).join("");
  $("filtro-mes").value = meses.includes(atual) ? atual : meses[0];
}

// Média dos dias já encerrados e com lançamento completo.
function media(lista) {
  const ok = lista.filter(k => fechado(k) && estado(dias[k].kcal, k) !== "incompleto");
  if (!ok.length) return null;
  const m = { n: ok.length };
  for (const c of ["kcal", "prot", "carb", "gord"]) m[c] = ok.reduce((s, k) => s + dias[k][c], 0) / ok.length;
  return m;
}

const saldo = kcal => !gasto ? "—" : (kcal > gasto ? "+" : "") + fmt(kcal - gasto);
const macro = (v, c) => !meta[c] ? fmt(v)
  : c === "prot" ? (v >= meta[c] ? `<span class="bom">${fmt(v)}</span>` : fmt(v))
  : (v > meta[c] ? `<span class="ruim">${fmt(v)}</span>` : fmt(v));
const trilho = (v, total, cor) => `<div class="trilho"><i class="${cor || ""}" style="width:${total ? Math.min(100, v / total * 100) : 0}%"></i></div>`;
const etiqueta = e => `<span class="etiqueta ${e}">${ESTADOS[e]}</span>`;

function desenharHoje() {
  const d = dias[hoje] || { kcal: 0, prot: 0, carb: 0, gord: 0 };
  const e = estado(d.kcal, hoje);
  $("hoje-data").textContent = nomeDia(hoje);
  $("hoje").innerHTML = [["Calorias", "kcal", "kcal"], ["Proteína", "prot", "g"], ["Carboidrato", "carb", "g"], ["Gordura", "gord", "g"]].map(([nome, c, un]) => {
    const v = d[c], m = meta[c], falta = m - v;
    const cor = c === "kcal" ? (e === "andamento" ? "" : e) : c === "prot" ? (v >= m ? "verde" : "") : (v > m ? "vermelho" : "");
    const nota = !m ? "Meta a preencher"
      : c === "prot" ? (falta > 0 ? `Faltam ${fmt(falta)} g` : "Meta batida")
      : falta >= 0 ? `Ainda cabem ${fmt(falta)} ${un}` : `${fmt(-falta)} ${un} acima da meta`;
    const alvo = m ? `${c === "prot" ? "de no mínimo" : "de até"} ${fmt(m)} ${un}` : un;
    return `<div class="cartao medida"><div>${nome}</div><div class="valor">${fmt(v)} <small>${alvo}</small></div>${trilho(v, m, cor)}<small>${nota}</small></div>`;
  }).join("");
}

function desenharCalendario(mes) {
  const [a, m] = mes.split("-").map(Number);
  const inicio = new Date(a, m - 1, 1), ultimo = new Date(a, m, 0).getDate();
  let h = SEMANA.map(s => `<div class="cab">${s}</div>`).join("") + '<div class="cab" style="padding-left:10px">média</div>';
  let n = 1 - inicio.getDay();
  while (n <= ultimo) {
    const semana = [];
    for (let i = 0; i < 7; i++, n++) {
      if (n < 1 || n > ultimo) { h += '<div class="celula fora"></div>'; continue; }
      const k = mes + "-" + String(n).padStart(2, "0"), d = dias[k];
      if (!d || !d.itens.length) { h += `<div class="celula"><span>${n}</span></div>`; continue; }
      semana.push(k);
      const e = estado(d.kcal, k);
      h += `<button class="celula ${e}" data-dia="${k}" title="${ESTADOS[e]}" aria-label="${nomeDia(k)}: ${fmt(d.kcal)} kcal, ${ESTADOS[e]}"><span>${n}</span><b>${fmt(d.kcal)}</b></button>`;
    }
    const s = media(semana);
    h += `<div class="semana">${s ? fmt(s.kcal) + trilho(s.kcal, gasto, estado(s.kcal)) : ""}</div>`;
  }
  $("calendario").innerHTML = h;
  const faixa = meta.kcal && gasto;
  $("legenda").innerHTML = [
    ["verde", faixa ? `No déficit: até ${fmt(meta.kcal)}` : "No déficit"],
    ["amarelo", faixa ? `Quase passou: até ${fmt(gasto)}` : "Quase passou"],
    ["vermelho", faixa ? `Passou: mais de ${fmt(gasto)}` : "Passou"],
    ["andamento", "Em andamento"],
    ["incompleto", faixa ? `Incompleto: menos de ${fmt(meta.kcal / 2)}` : "Incompleto"]
  ].map(([e, t]) => `<span><i class="${e}"></i>${t}</span>`).join("");
}

function cabecalho() {
  const th = (nome, v, texto) => `<th>${nome}<br><small>${v ? texto + " " + fmt(v) : "a preencher"}</small></th>`;
  return th("kcal", meta.kcal, "até") + th("Saldo", gasto && meta.kcal && meta.kcal - gasto, "meta")
    + th("Prot (g)", meta.prot, "mín.") + th("Carb (g)", meta.carb, "até") + th("Gord (g)", meta.gord, "até");
}
const celulas = d => `<td>${fmt(d.kcal)}</td><td>${saldo(d.kcal)}</td><td>${macro(d.prot, "prot")}</td><td>${macro(d.carb, "carb")}</td><td>${macro(d.gord, "gord")}</td>`;

function desenharDias(mes) {
  const lista = Object.keys(dias).filter(d => d.startsWith(mes)).sort().reverse();
  let h = `<table><tr><th>Dia</th><th class="esq">Resultado</th>${cabecalho()}</tr>`;
  if (!lista.length) h += '<tr><td colspan="7" class="vazio">Nenhum registro neste mês.</td></tr>';
  for (const k of lista) {
    const d = dias[k], aberto = abertos.has(k);
    h += `<tr class="dia" data-dia="${k}" id="d-${k}"><td><button class="abrir" aria-expanded="${aberto}">${nomeDia(k)}</button></td><td class="esq">${etiqueta(estado(d.kcal, k))}</td>${celulas(d)}</tr>`;
    if (!aberto) continue;
    for (const i of d.itens) {
      const qtd = i.qtd_g && !/ ml\)/.test(i.alimento) ? ` · ${esc(i.qtd_g)} g` : "";
      h += `<tr class="item"><td colspan="2">${esc(i.refeicao)}: ${esc(i.alimento)}${qtd}</td><td>${fmt(num(i.kcal))}</td><td></td><td>${fmt(num(i.prot))}</td><td>${fmt(num(i.carb))}</td><td>${fmt(num(i.gord))}</td></tr>`;
    }
    if (d.obs) h += `<tr class="item"><td colspan="7">Obs.: ${esc(d.obs)}</td></tr>`;
  }
  const m = media(lista);
  if (m) h += `<tr class="total"><td colspan="2">Média (${m.n} dia${m.n > 1 ? "s" : ""} encerrado${m.n > 1 ? "s" : ""})</td>${celulas(m)}</tr>`;
  $("dias").innerHTML = h + "</table>";
}

function desenharMeses() {
  const meses = [...new Set(Object.keys(dias).map(d => d.slice(0, 7)))].sort().reverse();
  let h = `<table><tr><th>Mês</th><th class="esq">Dias</th>${cabecalho()}</tr>`;
  if (!meses.length) h += '<tr><td colspan="7" class="vazio">Nenhum registro ainda.</td></tr>';
  for (const k of meses) {
    const lista = Object.keys(dias).filter(d => d.startsWith(k)), m = media(lista);
    const conta = ["verde", "amarelo", "vermelho"].map(e => {
      const n = lista.filter(d => fechado(d) && estado(dias[d].kcal, d) === e).length;
      return `<span class="etiqueta ${e}" title="${ESTADOS[e]}">${n}</span>`;
    }).join(" ");
    h += `<tr><td><b>${nomeMes(k)}</b></td><td class="esq">${conta}</td>${m ? celulas(m) : '<td colspan="5" class="vazio">A média aparece quando o primeiro dia encerrar.</td>'}</tr>`;
  }
  $("meses").innerHTML = h + "</table>";
}

function desenhar() {
  const mes = $("filtro-mes").value;
  desenharHoje(); desenharCalendario(mes); desenharDias(mes); desenharMeses();
}

$("filtro-mes").onchange = desenhar;
$("dias").onclick = e => {
  const tr = e.target.closest("tr.dia");
  if (!tr) return;
  const k = tr.dataset.dia;
  abertos.has(k) ? abertos.delete(k) : abertos.add(k);
  desenhar();
  document.querySelector(`#d-${CSS.escape(k)} .abrir`).focus({ preventScroll: true });
};
$("calendario").onclick = e => {
  const c = e.target.closest("button.celula");
  if (!c) return;
  abertos.add(c.dataset.dia);
  desenhar();
  document.getElementById("d-" + c.dataset.dia).scrollIntoView({ block: "nearest" });
};

async function carregar() {
  try {
    hoje = iso(new Date());
    const [refeicoes, registros, perfil] = await Promise.all([baixar("dados/refeicoes.csv"), baixar("dados/dias.csv"), baixar("dados/perfil.csv")]);
    lerPerfil(perfil);
    montar(refeicoes, registros);
    desenhar();
    $("info").textContent = "Dados lidos às " + new Date().toLocaleTimeString("pt-BR") + ". Clique num dia para ver o que foi comido. Médias só com dias encerrados e completos.";
  } catch (e) {
    $("info").textContent = "Não consegui ler os dados: " + e.message;
  }
}
carregar();
// Ao voltar para a aba, busca os dados de novo.
document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar(); });

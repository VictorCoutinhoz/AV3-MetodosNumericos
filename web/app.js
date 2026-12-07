"use strict";

const $ = id => document.getElementById(id);
const form = $("formulario");

const methodTitles = {
  bissecao: "Método da Bisseção",
  newton: "Método de Newton",
  euler: "Método de Euler",
  ponto_medio: "Método do Ponto Médio",
  euler_modificado: "Euler Modificado",
  rk4: "Runge-Kutta de 4ª ordem",
  sistemas: "Runge-Kutta para sistemas",
  adams: "Adams-Bashforth de 4ª ordem",
};

const exerciseDefaults = {
  funcao: "",
  a: "",
  b: "",
  p0: "",
  alfa: "",
  h: "",
  iniciais: "",
  criterio: "iteracoes",
  iteracoes: "3",
  tolerancia: "10^-2",
  limite: "1000",
};

let catalog = {}, examples = [], lastResult = null, version = 0;
let derivativeRequest = null;
let adamsPreviewRequest = null;
let calculating = false;

function group(id, visible) {
  $(id).hidden = !visible;
  $(id).querySelectorAll("input, select, textarea").forEach(input => {
    input.disabled = !visible;
  });
}

function visibility() {
  const method = $("metodo").value;
  const root = ["bissecao", "newton"].includes(method);
  const system = method === "sistemas";
  group("intervalo-fields", method !== "newton");
  group("newton-fields", method === "newton");
  group("raiz-fields", root);
  const fixed = form.elements.criterio.value === "iteracoes";
  group("iteracoes-field", root && fixed);
  group("tolerancia-fields", root && !fixed);
  group("edo-fields", !root);
  group("adams-fields", method === "adams");
  for (const id of ["p0", "alfa", "h", "tolerancia", "limite"])
    $(id).required = !$(id).disabled;

  $("funcao-label").textContent = system
    ? "Funções do sistema · uma por linha"
    : root
      ? "Função f(x)"
      : "Função f(t, y)";
  $("funcao").rows = system ? 3 : 2;
  $("funcao").placeholder = system
    ? "y2\n-y1"
    : root
      ? "sqrt(x) - cos(x)"
      : "y - t^2 + 1";

  const functionHelp = $("function-help");
  functionHelp.hidden = root;
  if (!root) {
    functionHelp.textContent = system
      ? "Linha 1: y1′; linha 2: y2′; e assim por diante. Use t, y1, y2…"
      : "Cole só a expressão. Use t para o tempo e y para a solução.";
  }
  $("alfa-label").textContent = system
    ? "Valores iniciais"
    : "Condição inicial · y(a)";
  $("system-initial-help").hidden = !system;
}

function invalidate() {
  version += 1;
  lastResult = null;
  $("resultado").hidden = true;
  $("error-box").hidden = true;
  $("output-status").textContent = "Aguardando cálculo";
  $("copiar").textContent = "Copiar tabela";
}

function updateCalculateButton() {
  const needsDerivative = $("metodo").value === "newton" && $("derivative-preview").hidden;
  $("calcular").disabled = calculating || needsDerivative;
}

function resetDerivative() {
  derivativeRequest?.abort();
  derivativeRequest = null;
  $("derivar").disabled = false;
  $("derivar").textContent = "Calcular derivada";
  $("derivative-preview").replaceChildren();
  $("derivative-preview").hidden = true;
  $("derivative-error").hidden = true;
  updateCalculateButton();
}

function fill(data) {
  for (const [key, defaultValue] of Object.entries(exerciseDefaults)) {
    const value = data[key] ?? defaultValue;
    if (key === "criterio") {
      form.querySelectorAll('[name="criterio"]').forEach(radio => {
        radio.checked = radio.value === value;
      });
    } else $(key).value = value;
  }
  visibility();
  resetDerivative();
  invalidate();
}

function listExamples(method) {
  examples = catalog[method] || [];
  const select = $("exemplo");
  select.replaceChildren(new Option("Selecione um exercício…", ""));
  examples.forEach((example, index) => select.add(new Option(example.nome, String(index))));
}

function selectExample(index) {
  const exercise = examples[index];
  $("exemplo").value = exercise ? String(index) : "";
  fill(exercise || {});
  refreshAdamsPreview();
}

function chooseMethod(method) {
  $("metodo").value = method;
  document.querySelectorAll(".method").forEach(button => {
    const active = button.dataset.metodo === method;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  $("method-title").textContent = methodTitles[method];
  listExamples(method);
  selectExample(0);
}

function number(value) {
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  return magnitude < 0.000001 || magnitude >= 1e10
    ? value.toExponential(6)
    : Number(value.toPrecision(11)).toString();
}

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

async function postCalculation(path, data, signal) {
  const response = await fetch(path, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(data),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.erro || "Não foi possível concluir o cálculo.");
  return result;
}

function mathNode(markup) {
  const formula = new DOMParser().parseFromString(markup, "application/xml").documentElement;
  if (formula.localName !== "math" || formula.namespaceURI !== "http://www.w3.org/1998/Math/MathML") {
    return null;
  }
  return document.importNode(formula, true);
}

function clearAdamsPreview() {
  adamsPreviewRequest?.abort();
  adamsPreviewRequest = null;
  $("adams-preview").hidden = true;
  $("adams-preview").replaceChildren();
}

async function refreshAdamsPreview() {
  clearAdamsPreview();
  if ($("metodo").value !== "adams") return;

  const exata = examples[$("exemplo").value]?.exata || "";
  const alfa = $("alfa").value.trim();
  const iniciais = $("iniciais").value.trim();
  if (!exata && !alfa && !iniciais) return;

  const request = new AbortController();
  adamsPreviewRequest = request;
  try {
    const result = await postCalculation("/api/notacao-adams", {exata, alfa, iniciais}, request.signal);
    if (adamsPreviewRequest !== request) return;
    const formulas = [result.exata, ...result.iniciais].filter(Boolean).map(mathNode).filter(Boolean);
    $("adams-preview").replaceChildren(...formulas);
    $("adams-preview").hidden = formulas.length === 0;
  } catch {
    // A calculadora valida os campos ao executar o método.
  } finally {
    if (adamsPreviewRequest === request) adamsPreviewRequest = null;
  }
}

function render(result) {
  const detail = result.detalhes;
  const root = "iteracoes" in detail;
  $("error-box").hidden = true;
  $("resultado").hidden = false;
  $("output-status").textContent = result.estado === "iteracoes"
    ? "Iteração calculada"
    : result.estado === "exata"
      ? "Raiz exata"
      : result.estado === "convergiu"
        ? "Tolerância atingida"
        : "Cálculo concluído";

  $("result-cards").replaceChildren();
  result.resultado.forEach((value, i) => {
    const card = element("div", undefined, "result-card");
    card.append(
      element("span", root ? `Aproximação · ${result.rotulos[i]}` : result.rotulos[i], "result-label"),
      element("strong", number(value), "result-value")
    );
    $("result-cards").append(card);
  });

  const details = root
    ? [
        ["Iterações realizadas", String(detail.iteracoes)],
        ["f(p) · resíduo", number(detail.residuo)]
      ]
    : [
        ["Passos realizados", String(detail.passos)],
        ["Tamanho do passo · h", number(detail.h)]
      ];
  if (detail.tolerancia !== null && detail.tolerancia !== undefined)
    details.push(["Tolerância solicitada", number(detail.tolerancia)]);
  if (detail.intervalo) details.push(["Intervalo original", `[${detail.intervalo.map(number).join("; ")}]`]);
  $("result-details").replaceChildren();
  details.forEach(([name, value]) => {
    const item = element("div");
    item.append(element("dt", name), element("dd", value));
    $("result-details").append(item);
  });

  $("table-title").textContent = root ? "Iterações" : "Passos";
  const columnLabels = {
    i: [root ? "Iteração" : "Passo"],
    a: ["Limite inferior", "a"],
    b: ["Limite superior", "b"],
    "p anterior": ["Aproximação anterior", "pᵢ₋₁"],
    "pᵢ": [$("metodo").value === "bissecao" ? "Ponto médio" : "Aproximação", "pᵢ"],
    "f(pᵢ)": ["Valor da função", "f(pᵢ)"],
    "(b − a)/2": ["Meia largura", "(b − a)/2"],
    "|pᵢ − pᵢ₋₁|": ["Diferença absoluta", "|pᵢ − pᵢ₋₁|"],
    t: ["Tempo", "t"],
    "y ≈ w": ["Aproximação", "y ≈ w"],
  };
  const headings = result.colunas.map(column => columnLabels[column] || [column]);
  const approximation = result.colunas.indexOf("pᵢ");
  const head = element("tr");
  headings.forEach(([label, symbol], index) => {
    const cell = element("th", label);
    cell.scope = "col";
    if (symbol) cell.append(element("small", symbol));
    if (index === approximation) cell.classList.add("approximation-column");
    head.append(cell);
  });
  $("table-head").replaceChildren(head);

  const rows = document.createDocumentFragment();
  result.linhas.forEach(line => {
    const row = element("tr");
    line.forEach((value, index) => {
      const cell = element("td", number(value));
      if (index === approximation) cell.classList.add("approximation-column");
      row.append(cell);
    });
    rows.append(row);
  });
  $("table-body").replaceChildren(rows);
  $("copiar").disabled = result.linhas.length === 0;
  lastResult = {
    colunas: headings.map(([label, symbol]) => symbol ? `${label} (${symbol})` : label),
    linhas: result.linhas,
  };
}

$("metodos").addEventListener("click", event => {
  const button = event.target.closest("[data-metodo]");
  if (button) chooseMethod(button.dataset.metodo);
});

$("exemplo").addEventListener("change", () => {
  const index = $("exemplo").value;
  if (index !== "") selectExample(Number(index));
  else refreshAdamsPreview();
});

for (const id of ["alfa", "iniciais"]) {
  $(id).addEventListener("input", clearAdamsPreview);
  $(id).addEventListener("change", refreshAdamsPreview);
}

form.addEventListener("input", event => {
  if (event.target.id === "exemplo") return;
  invalidate();
  if (event.target.name === "funcao") resetDerivative();
  if (event.target.name === "criterio") visibility();
  if ($("exemplo").value !== "" && ["funcao", "a", "b", "p0", "alfa"].includes(event.target.name)) {
    $("exemplo").value = "";
    if (event.target.name !== "alfa") refreshAdamsPreview();
  }
});

$("derivar").addEventListener("click", async () => {
  const input = $("funcao");
  if (!input.reportValidity()) return;

  resetDerivative();
  invalidate();
  const request = new AbortController();
  derivativeRequest = request;
  $("derivar").disabled = true;
  $("derivar").textContent = "Calculando derivada…";

  try {
    const result = await postCalculation("/api/derivar", {funcao: input.value}, request.signal);
    if (derivativeRequest !== request) return;
    const preview = $("derivative-preview");
    const formula = mathNode(result.mathml);
    if (formula) {
      preview.replaceChildren(formula);
    } else {
      preview.textContent = `f′(x) = ${result.derivada}`;
    }
    preview.hidden = false;
  } catch (error) {
    if (derivativeRequest !== request) return;
    $("derivative-error").textContent = error instanceof TypeError
      ? "Não foi possível conectar à calculadora."
      : error.message;
    $("derivative-error").hidden = false;
  } finally {
    if (derivativeRequest === request) {
      derivativeRequest = null;
      $("derivar").disabled = false;
      $("derivar").textContent = "Calcular derivada";
      updateCalculateButton();
    }
  }
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if ($("calcular").disabled) return;
  invalidate();
  const requestVersion = version;
  const data = Object.fromEntries(new FormData(form));
  calculating = true;
  updateCalculateButton();
  $("calcular").textContent = "Calculando…";
  $("output-status").textContent = "Calculando…";

  try {
    const result = await postCalculation("/api/calcular", data);
    if (requestVersion !== version) return;
    render(result);
  } catch (error) {
    if (requestVersion !== version) return;
    $("error-box").hidden = false;
    $("error-message").textContent = error instanceof TypeError
      ? "Não foi possível conectar à calculadora. Confira se o servidor Python continua aberto."
      : error.message;
    $("output-status").textContent = "Revise os dados";
  } finally {
    calculating = false;
    updateCalculateButton();
    $("calcular").textContent = "Calcular aproximação";
  }
});

$("copiar").addEventListener("click", async () => {
  if (!lastResult) return;
  const text = [lastResult.colunas, ...lastResult.linhas]
    .map(row => row.join("\t"))
    .join("\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copiar").textContent = "Tabela copiada";
  } catch {
    $("copiar").textContent = "Selecione a tabela para copiar";
  }
});

async function loadCatalog() {
  const initialVersion = version;
  try {
    const response = await fetch("/exercicios.json");
    if (!response.ok) throw new Error();
    catalog = await response.json();
    listExamples($("metodo").value);
    if (version === initialVersion) selectExample(0);
  } catch {
    $("exemplo").options[0].textContent = "Exercícios indisponíveis";
    $("exemplo").disabled = true;
  }
}

chooseMethod("bissecao");
loadCatalog();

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

const methodRules = {
  bissecao: ["pᵢ =", "a + b", "2"],
  newton: ["pᵢ = pᵢ₋₁ −", "f(pᵢ₋₁)", "f′(pᵢ₋₁)"],
  euler: ["wᵢ₊₁ = wᵢ + h f(tᵢ, wᵢ)"],
  ponto_medio: ["wᵢ₊₁ = wᵢ + h f(tᵢ + h/2, wᵢ + h f(tᵢ, wᵢ)/2)"],
  euler_modificado: ["wᵢ₊₁ = wᵢ + h", "k₁ + k₂", "2"],
  rk4: ["wᵢ₊₁ = wᵢ +", "k₁ + 2k₂ + 2k₃ + k₄", "6"],
  sistemas: ["𝐰ᵢ₊₁ = 𝐰ᵢ +", "𝐤₁ + 2𝐤₂ + 2𝐤₃ + 𝐤₄", "6"],
  adams: ["wᵢ₊₁ = wᵢ + h", "55fᵢ − 59fᵢ₋₁ + 37fᵢ₋₂ − 9fᵢ₋₃", "24"],
};

const adamsPreviewFields = ["funcao", "exata", "alfa", "iniciais", "a", "h", "inicio"];
const radioFields = ["criterio", "inicio"];
const startHelp = {
  rk4: "w₁, w₂ e w₃ vêm de três passos de Runge-Kutta de 4ª ordem, a partir de w₀.",
  exata: "w₁ = y(a + h), w₂ = y(a + 2h) e w₃ = y(a + 3h), pela solução exata acima.",
  informar: "Separe por ponto e vírgula, como no material.",
};
const startLabels = {rk4: "Runge-Kutta 4", exata: "Solução exata", informar: "Informados"};
const exerciseDefaults = {
  funcao: "",
  a: "",
  b: "",
  p0: "",
  alfa: "",
  h: "",
  exata: "",
  inicio: "rk4",
  iniciais: "",
  criterio: "iteracoes",
  iteracoes: "3",
  tolerancia: "10^-2",
  limite: "1000",
};

// catalog: exercícios das notas (web/exercicios.json). saved: os salvos em meus_exercicios.json.
let catalog = {}, saved = [], examples = [], lastResult = null, version = 0;
let originalExerciseInputs = null;
let activeExercise = null;
let resumeSaveDetails = false;
let derivativeRequest = null;
let adamsPreviewRequest = null;
let functionPreviewRequest = null;
let functionPreviewTimer = null;
let calculating = false;
const resultViews = ["quadro", "tabela"];
let resultView = "quadro";
let sequenceIndex = 0;
let boardLines = [];
let writtenLines = 0;
let sequenceTimer = null;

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
  const start = form.elements.inicio.value;
  group("iniciais-field", method === "adams" && start === "informar");
  $("iniciais").required = !$("iniciais").disabled;
  $("exata").required = method === "adams" && start === "exata";
  $("inicio-help").textContent = startHelp[start] + " São necessários pelo menos 4 passos.";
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

function setCalculationStatus(state, label) {
  const status = $("output-status");
  status.dataset.state = state;
  status.textContent = label;
  $("result-guide").hidden = state !== "idle";
}

function invalidate() {
  version += 1;
  stopSequence();
  lastResult = null;
  $("calculo-sequencia").hidden = true;
  $("resultado").hidden = true;
  $("ver-resultado").hidden = true;
  $("bissecao-visual").hidden = true;
  $("error-box").hidden = true;
  setCalculationStatus("idle", "Aguardando cálculo");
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
  // Exercícios antigos só tinham iniciais: valores escritos valem como "Informar".
  if (data.inicio === undefined && data.iniciais) data = {...data, inicio: "informar"};
  if (data.criterio === undefined && data.tolerancia && !data.iteracoes) data = {...data, criterio: "tolerancia"};
  for (const [key, defaultValue] of Object.entries(exerciseDefaults)) {
    const value = data[key] ?? defaultValue;
    if (radioFields.includes(key)) {
      form.querySelectorAll(`[name="${key}"]`).forEach(radio => {
        radio.checked = radio.value === value;
      });
    } else $(key).value = value;
  }
  visibility();
  resetDerivative();
  refreshFunctionPreview(0);
  invalidate();
}

function listExamples(method) {
  const material = catalog[method] || [];
  examples = [...material, ...saved];
  const select = $("exemplo");
  const blank = new Option("Exercício personalizado", "");
  blank.disabled = true;
  select.replaceChildren(blank);
  for (const [label, items] of [
    ["Meus exercícios", saved.filter(item => item.tipo !== "exemplo")],
    ["Meus exemplos", saved.filter(item => item.tipo === "exemplo")],
    ["Notas de aula", material],
  ]) {
    if (!items.length) continue;
    const optgroup = document.createElement("optgroup");
    optgroup.label = label;
    for (const item of items) {
      const name = item.id ? item.nome + " · " + methodTitles[item.metodo] : item.nome;
      optgroup.append(new Option(name, String(examples.indexOf(item))));
    }
    select.append(optgroup);
  }
}

function formInputs() {
  return Object.fromEntries(new FormData(form));
}

function hasExerciseChanges() {
  const inputs = formInputs();
  return originalExerciseInputs && Object.keys(exerciseDefaults)
    .some(key => inputs[key] !== originalExerciseInputs[key]);
}

function updateExerciseVariation() {
  const notice = $("exercicio-variacao");
  const message = hasExerciseChanges() ? "Alterações ainda não salvas" : "";
  if (notice.textContent !== message) notice.textContent = message;
  $("exercicio-contexto").hidden = !activeExercise && !message;
}

function showExerciseContext(exercise) {
  activeExercise = exercise || null;
  originalExerciseInputs = formInputs();
  resumeSaveDetails = false;
  const page = $("exercicio-pagina");
  const note = $("exercicio-nota");
  if (exercise?.id) {
    const kind = exercise.tipo === "exemplo" ? "Meu exemplo" : "Meu exercício";
    page.textContent = exercise.referencia ? kind + " · " + exercise.referencia : kind;
  } else {
    page.textContent = exercise?.pagina ? "Notas de aula, p. " + exercise.pagina : "";
  }
  $("excluir-exercicio").hidden = !exercise?.id;
  $("salvar-exercicio").textContent = exercise?.id ? "Salvar alterações" : "Salvar exercício";
  note.textContent = exercise?.nota || "";
  page.hidden = !page.textContent;
  note.hidden = !note.textContent;
  $("exercicio-contexto").hidden = !exercise;
  updateExerciseVariation();
}

function selectExample(index) {
  const exercise = examples[index];
  $("exemplo").value = exercise ? String(index) : "";
  fill(exercise || {criterio: "tolerancia"});
  showExerciseContext(exercise);
  refreshAdamsPreview();
}

function showMethodRule(method) {
  const [expression, numerator, denominator] = methodRules[method];
  const rule = $("method-rule");
  const formula = element("span", expression);
  formula.setAttribute("aria-hidden", "true");
  rule.replaceChildren(formula);
  if (denominator) {
    const fraction = element("span", undefined, "method-fraction");
    fraction.setAttribute("aria-hidden", "true");
    fraction.append(element("span", numerator), element("span", denominator));
    rule.append(fraction);
  }
  rule.setAttribute("aria-label", denominator
    ? expression + " (" + numerator + ") / (" + denominator + ")"
    : expression);
}

function chooseMethod(method, exercise = catalog[method]?.[0]) {
  $("metodo").value = method;
  document.querySelectorAll(".method").forEach(button => {
    const active = button.dataset.metodo === method;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  $("metodo-movel").value = method;
  $("method-title").textContent = methodTitles[method];
  showMethodRule(method);
  $("result-guide").textContent = {
    bissecao: "Selecione uma iteração depois de calcular para ver qual metade do intervalo foi mantida.",
    newton: "Calcule a derivada para liberar a aproximação e acompanhar os chutes na tabela.",
  }[method] || "Percorra os passos na resolução ou abra a aba Tabela para consultar os valores.";
  listExamples(method);
  selectExample(examples.indexOf(exercise));
}

// Pergunta antes de trocar o exercício quando há valores alterados e ainda não salvos.
// Responde true para seguir com a troca e false para continuar editando.
function canReplaceExercise() {
  if (!hasExerciseChanges()) return Promise.resolve(true);
  const dialog = $("dialogo-descartar");
  dialog.returnValue = "";
  dialog.showModal();
  $("descartar-cancelar").focus();
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "descartar"), {once: true});
  });
}

async function switchMethod(method) {
  if (method !== $("metodo").value && await canReplaceExercise()) chooseMethod(method);
  $("metodo-movel").value = $("metodo").value;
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

function criarLinhaNotacao(texto) {
  const linha = element("p", undefined, "quadro-linha");
  linha.append(formatarNotacaoDoQuadro(texto));
  return linha;
}

function refreshFunctionPreview(delay = 140) {
  clearTimeout(functionPreviewTimer);
  functionPreviewRequest?.abort();
  functionPreviewRequest = null;
  const preview = $("funcao-previa");
  const funcao = $("funcao").value.trim();
  const metodo = $("metodo").value;

  if (!funcao || delay === 0) {
    preview.replaceChildren();
    preview.hidden = true;
  }
  if (!funcao) return;

  functionPreviewTimer = setTimeout(async () => {
    const request = new AbortController();
    functionPreviewRequest = request;
    try {
      const {linhas} = await postCalculation("/api/notacao-funcao", {funcao, metodo}, request.signal);
      if (functionPreviewRequest !== request) return;
      preview.replaceChildren(...linhas.map(criarLinhaNotacao));
      preview.hidden = linhas.length === 0;
    } catch {
      if (functionPreviewRequest !== request) return;
      preview.replaceChildren();
      preview.hidden = true;
    } finally {
      if (functionPreviewRequest === request) functionPreviewRequest = null;
    }
  }, delay);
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

  const inicio = form.elements.inicio.value;
  const exata = $("exata").value.trim();
  const alfa = $("alfa").value.trim();
  const iniciais = inicio === "informar" ? $("iniciais").value.trim() : "";
  if (!exata && !alfa && !iniciais) return;

  const request = new AbortController();
  adamsPreviewRequest = request;
  try {
    const data = {exata, alfa, iniciais, inicio, funcao: $("funcao").value, a: $("a").value, h: $("h").value};
    const result = await postCalculation("/api/notacao-adams", data, request.signal);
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

function showBisectionStep(index) {
  const lines = lastResult.linhas;
  const [iteration, a, b, midpoint, value] = lines[index];
  const next = lines[index + 1];
  const track = $("bissecao-reta");
  track.dataset.metade = next ? (next[1] === a ? "esquerda" : "direita") : "";
  $("bissecao-a").textContent = "a = " + number(a);
  $("bissecao-p").textContent = "p" + iteration + " = " + number(midpoint);
  $("bissecao-b").textContent = "b = " + number(b);

  let outcome = "Última iteração solicitada.";
  if (next) {
    outcome = "Intervalo mantido: [" + number(next[1]) + "; " + number(next[2]) + "].";
  } else if (lastResult.estado === "exata") {
    outcome = "Raiz exata no ponto médio.";
  } else if (lastResult.estado === "convergiu") {
    outcome = "Tolerância atingida pela meia largura do intervalo.";
  }
  $("bissecao-resumo").textContent = "f(p" + iteration + ") = " + number(value) + ". " + outcome;
}

function stopSequence() {
  clearInterval(sequenceTimer);
  sequenceTimer = null;
  $("quadro-demonstracao").classList.remove("quadro-escrevendo");
}

function showFinalResult(visible) {
  $("result-cards").hidden = !visible;
  $("result-details").hidden = !visible;
  $("result-parada").hidden = !visible || !$("result-parada").textContent;
}

// Explica, com a conta da última linha, por que a bisseção ou Newton parou.
function stopExplanation(result) {
  const detail = result.detalhes;
  const last = result.linhas.at(-1);
  if (!("iteracoes" in detail) || !last) return "";
  const iteration = last[0];
  if (result.estado === "iteracoes") {
    return `Parou na iteração ${iteration} porque ela é a iteração pedida.`;
  }
  if (result.estado === "exata") {
    return `Parou na iteração ${iteration} porque f(p${iteration}) = 0, então p${iteration} é uma raiz exata.`;
  }
  if (result.estado === "convergiu") {
    // Os espaços fixos ( ) impedem que a quebra de linha separe uma conta do seu valor.
    const measure = "derivada" in detail ? `|p${iteration} − p${iteration - 1}|` : "(b − a)/2";
    return `Parou na iteração ${iteration} porque ${measure} = ${number(last.at(-1))} ` +
      `ficou menor que TOL = ${number(detail.tolerancia)}.`;
  }
  return "";
}

function isRootMethod(method) {
  return method === "bissecao" || method === "newton";
}

function updateSequenceButton() {
  if (!lastResult) return;
  const complete = writtenLines === boardLines.length;
  const last = sequenceIndex === lastResult.linhas.length - 1;
  // Um botão só conduz a aula: escreve a próxima linha, passa para a próxima etapa e, no fim, mostra o resultado.
  $("calculo-proxima-linha").textContent = !complete
    ? "Próxima linha"
    : last
      ? "Ver resultado"
      : isRootMethod(lastResult.metodo) ? "Próxima iteração" : "Próximo passo";
  $("calculo-reproducao").textContent = sequenceTimer === null ? "Reproduzir" : "Pausar";
  $("calculo-final").hidden = complete && last;
  // O diagrama revela a metade escolhida, então só aparece depois que o quadro explica a escolha.
  $("bissecao-visual").hidden = lastResult.metodo !== "bissecao" || sequenceIndex < 0 || !complete;
}

function writeBoardLines(limit) {
  const board = $("quadro-demonstracao");
  while (writtenLines < limit) {
    const line = criarLinhaNotacao(boardLines[writtenLines]);
    writtenLines++;
    if (writtenLines === boardLines.length) line.classList.add("quadro-conclusao");
    board.append(line);
  }
  $("calculo-progresso").max = boardLines.length;
  $("calculo-progresso").value = writtenLines;
  if (writtenLines === boardLines.length) {
    stopSequence();
    if (sequenceIndex === lastResult.linhas.length - 1) showFinalResult(true);
  }
  updateSequenceButton();
}

// complete: true mostra a conta inteira, para consultar uma etapa aberta pelo seletor ou pela tabela.
// Sem ele, o quadro começa na primeira linha, para apresentar a etapa aos poucos.
function showSequenceStep(index, complete = false) {
  $("quadro-etapa").value = String(index);
  if (lastResult.metodo === "bissecao") showBisectionStep(index);
  const table = $("table-body");
  table.querySelector('[aria-current="true"]')?.removeAttribute("aria-current");
  table.rows[index].setAttribute("aria-current", "true");

  resetBoard(index);
  if (complete) writeBoardLines(boardLines.length);
}

function showFinalStep() {
  const end = lastResult.linhas.length - 1;
  // Vou para a última etapa, para o quadro e o cartão mostrarem a mesma iteração.
  if (end >= 0 && sequenceIndex !== end) showSequenceStep(end, true);
  else writeBoardLines(boardLines.length);
  showFinalResult(true);
  $("result-cards").focus();
}

function resetBoard(index) {
  const component = lastResult.metodo === "sistemas" ? Number($("quadro-variavel").value) : 0;
  boardLines = linhasDoQuadro(lastResult, index, component, number);
  sequenceIndex = index;
  stopSequence();
  showFinalResult(false);
  $("quadro-demonstracao").replaceChildren();
  writtenLines = 0;
  writeBoardLines(1);
}

function playSequence() {
  if (writtenLines === boardLines.length) resetBoard(sequenceIndex);
  if (writtenLines === boardLines.length) return;
  $("quadro-demonstracao").classList.add("quadro-escrevendo");
  sequenceTimer = setInterval(() => {
    writeBoardLines(writtenLines + 1);
  }, 610);
  updateSequenceButton();
}

function setupSequence() {
  const {linhas, metodo} = lastResult;
  const end = linhas.length - 1;
  const root = isRootMethod(metodo);
  $("calculo-sequencia").hidden = false;
  $("quadro-etapa-campo").hidden = end < 0;
  $("calculo-etapa").hidden = end >= 0;

  if (end < 0) {
    $("calculo-etapa").textContent = metodo === "newton" ? "Aproximação inicial" : "Raiz no extremo";
    resetBoard(-1);
    return;
  }
  $("quadro-etapa-rotulo").textContent = root ? "Iteração" : "Passo";
  $("quadro-etapa-total").textContent = "de " + linhas[end][0];
  $("quadro-etapa").replaceChildren(...linhas.map(([step], index) => new Option(String(step), String(index))));
  // No Adams, os passos 1 a 3 são os valores iniciais; a fórmula começa no passo 4.
  const first = root ? 0 : metodo === "adams" ? 4 : 1;
  showSequenceStep(Math.min(first, end));
}

function selectResultView(view, focus = false) {
  resultView = view;
  for (const name of resultViews) {
    const active = name === view;
    const tab = $("aba-" + name);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    $("painel-" + name).hidden = !active;
  }
  if (view === "tabela") {
    stopSequence();
    updateSequenceButton();
  }
  if (focus) $("aba-" + view).focus();
}

function render(result) {
  const detail = result.detalhes;
  const root = "iteracoes" in detail;
  const toleranceStatus = "derivada" in detail
    ? "Tolerância entre iterações atingida"
    : "Tolerância atingida";
  $("error-box").hidden = true;
  $("resultado").hidden = false;
  $("ver-resultado").hidden = false;
  setCalculationStatus("done", result.estado === "iteracoes"
    ? "Iteração calculada"
    : result.estado === "exata"
      ? "Raiz exata"
      : result.estado === "convergiu"
        ? toleranceStatus
        : "Cálculo concluído");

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
  if (detail.inicio) details.push(["Valores iniciais · w₁, w₂, w₃", startLabels[detail.inicio]]);
  const finalError = result.comparacao?.at(-1)?.[1];
  if (result.comparacao) details.push(["Erro em b · |y(b) − w|", finalError === null ? "—" : number(finalError)]);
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
    "y(t)": ["Solução exata", "y(tᵢ)"],
    "|y(t) − w|": ["Erro", "|y(tᵢ) − wᵢ|"],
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

  // A comparação com a solução exata entra só na tabela; o quadro continua lendo result.linhas.
  const tableRows = result.comparacao
    ? result.linhas.map((line, index) => [...line, ...result.comparacao[index]])
    : result.linhas;
  const rows = document.createDocumentFragment();
  tableRows.forEach((line, index) => {
    const row = element("tr");
    row.dataset.iteracao = index;
    line.forEach((value, index) => {
      const cell = element("td", value === null ? "—" : number(value));
      if (index === 0) {
        const button = element("button", cell.textContent, "table-step");
        button.type = "button";
        button.setAttribute("aria-label", `Abrir ${root ? "iteração" : "passo"} ${value} no quadro`);
        cell.replaceChildren(button);
      }
      if (index === approximation) cell.classList.add("approximation-column");
      row.append(cell);
    });
    rows.append(row);
  });
  $("table-body").replaceChildren(rows);
  const stop = stopExplanation(result);
  $("result-parada").textContent = stop;
  $("table-parada").textContent = stop;
  $("table-parada").hidden = !stop;
  const hasRows = result.linhas.length > 0;
  $("copiar").disabled = !hasRows;
  $("table-scroll").hidden = !hasRows;
  $("table-help").hidden = !hasRows;
  $("table-empty").hidden = hasRows;
  lastResult = {
    colunas: headings.map(([label, symbol]) => symbol ? `${label} (${symbol})` : label),
    linhas: result.linhas,
    tabela: tableRows,
    metodo: $("metodo").value,
    estado: result.estado,
    inicio: result.inicio,
    quadro: result.quadro,
    resultado: result.resultado,
    h: detail.h,
  };

  const variables = lastResult.metodo === "sistemas" ? result.colunas.slice(2) : [];
  $("quadro-variavel-campo").hidden = variables.length < 2;
  $("quadro-variavel").replaceChildren(...variables.map((variable, index) => new Option(variable, index)));
  setupSequence();
  selectResultView(resultView);
}

$("calculo-proxima-linha").addEventListener("click", () => {
  stopSequence();
  if (writtenLines < boardLines.length) writeBoardLines(writtenLines + 1);
  else if (sequenceIndex < lastResult.linhas.length - 1) showSequenceStep(sequenceIndex + 1);
  else showFinalStep();
});

$("calculo-reproducao").addEventListener("click", () => {
  if (sequenceTimer === null) {
    playSequence();
  } else {
    stopSequence();
    updateSequenceButton();
  }
});

$("calculo-final").addEventListener("click", showFinalStep);

$("quadro-etapa").addEventListener("change", event => showSequenceStep(Number(event.target.value), true));
$("quadro-variavel").addEventListener("change", () => showSequenceStep(sequenceIndex, true));

$("abas-resultado").addEventListener("click", event => {
  const tab = event.target.closest("[data-view]");
  if (tab) selectResultView(tab.dataset.view);
});

$("abas-resultado").addEventListener("keydown", event => {
  const current = resultViews.indexOf(resultView);
  const next = {
    ArrowRight: (current + 1) % resultViews.length,
    ArrowLeft: (current + resultViews.length - 1) % resultViews.length,
    Home: 0,
    End: resultViews.length - 1,
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  selectResultView(resultViews[next], true);
});

$("ver-resultado").addEventListener("click", event => {
  event.preventDefault();
  const title = $("result-title");
  title.focus({preventScroll: true});
  title.scrollIntoView({block: "start"});
});

$("table-body").addEventListener("click", event => {
  const row = event.target.closest("tr[data-iteracao]");
  if (!row) return;
  showSequenceStep(Number(row.dataset.iteracao), true);
  selectResultView("quadro", true);
});

$("metodos").addEventListener("click", event => {
  const button = event.target.closest("[data-metodo]");
  if (button) switchMethod(button.dataset.metodo);
});

$("exemplo").addEventListener("change", async () => {
  const exercise = examples[$("exemplo").value];
  if (!(await canReplaceExercise())) {
    $("exemplo").value = activeExercise ? String(examples.indexOf(activeExercise)) : "";
  } else if (exercise?.id && exercise.metodo !== $("metodo").value) {
    chooseMethod(exercise.metodo, exercise);
  } else {
    selectExample(examples.indexOf(exercise));
  }
});

$("novo-exercicio").addEventListener("click", async () => {
  if (!(await canReplaceExercise())) return;
  selectExample(-1);
  $("funcao").focus();
});

// Enquanto um desses campos é digitado, a prévia do Adams some; ela volta quando o campo muda.
form.addEventListener("change", event => {
  if (adamsPreviewFields.includes(event.target.name)) refreshAdamsPreview();
});

form.addEventListener("input", event => {
  if (event.target.id === "exemplo") return;
  invalidate();
  if (event.target.name === "funcao") {
    resetDerivative();
    refreshFunctionPreview();
  }
  if (radioFields.includes(event.target.name)) visibility();
  updateExerciseVariation();
  if (adamsPreviewFields.includes(event.target.name)) clearAdamsPreview();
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
  const data = formInputs();
  data.quadro = true;
  calculating = true;
  updateCalculateButton();
  $("calcular").textContent = "Calculando…";
  setCalculationStatus("busy", "Calculando…");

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
    setCalculationStatus("error", "Revise os dados");
  } finally {
    calculating = false;
    updateCalculateButton();
    $("calcular").textContent = "Calcular aproximação";
  }
});

$("copiar").addEventListener("click", async () => {
  if (!lastResult) return;
  const text = [lastResult.colunas, ...lastResult.tabela]
    .map(row => row.map(value => value ?? "").join("\t"))
    .join("\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copiar").textContent = "Tabela copiada";
  } catch {
    $("copiar").textContent = "Selecione a tabela para copiar";
  }
});

async function getJson(path) {
  const response = await fetch(path);
  const result = await response.json();
  if (!response.ok) throw new Error(result.erro || "Não foi possível carregar os exercícios.");
  return result;
}

function showSavedError(message) {
  $("exercicios-erro").textContent = message;
  $("exercicios-erro").hidden = !message;
}

async function loadCatalog() {
  const initialVersion = version;
  const [material, mine] = await Promise.allSettled([getJson("/exercicios.json"), getJson("/api/exercicios")]);
  catalog = material.status === "fulfilled" ? material.value : {};
  saved = mine.status === "fulfilled" ? mine.value.exercicios : [];
  // Se o arquivo dos salvos não abrir, o servidor também recusa salvar, para não apagá-lo.
  const errors = [];
  if (material.status === "rejected") errors.push("Não foi possível carregar as notas de aula.");
  if (mine.status === "rejected") errors.push("Não foi possível carregar seus exercícios.");
  showSavedError(errors.join(" "));
  const method = $("metodo").value;
  listExamples(method);
  if (version === initialVersion) selectExample(examples.indexOf(catalog[method]?.[0]));
  else $("exemplo").value = "";
}

// Mostra o exercício salvo no menu sem preencher de novo o formulário,
// para não apagar o resultado nem a derivada que já estão na tela.
function markSaved(id, message) {
  listExamples($("metodo").value);
  const index = examples.findIndex(item => item.id === id);
  $("exemplo").value = index < 0 ? "" : String(index);
  showExerciseContext(examples[index]);
  if (message) {
    $("exercicio-contexto").hidden = false;
    $("exercicio-variacao").textContent = message;
  }
}

function showSaveSummary(inputs) {
  const summary = $("salvar-resumo");
  summary.replaceChildren();
  const row = (label, value) => summary.append(element("dt", label), element("dd", value));
  const system = inputs.metodo === "sistemas";
  row(system ? "Sistema" : $("funcao-label").textContent, inputs.funcao.trim());
  if (inputs.p0 !== undefined) row("Ponto inicial · p₀", inputs.p0);
  if (inputs.a !== undefined) row("Intervalo", "[" + inputs.a + " ; " + inputs.b + "]");
  if (inputs.criterio === "tolerancia") {
    row("Tolerância", inputs.tolerancia);
    row("Máximo de iterações", inputs.limite);
  } else if (inputs.criterio === "iteracoes") {
    row("Iteração desejada", inputs.iteracoes);
  }
  if (inputs.alfa !== undefined) row(system ? "Valores iniciais" : "Condição inicial · y(a)", inputs.alfa);
  if (inputs.h !== undefined) row("Passo · h", inputs.h);
  if (inputs.inicio) row("Origem de w₁, w₂, w₃", startLabels[inputs.inicio]);
  if (inputs.iniciais) row("w₁, w₂, w₃", inputs.iniciais);
  if (inputs.exata) row("Solução exata · y(t)", inputs.exata);
}

function openSaveDialog() {
  if (!form.reportValidity()) return;
  const method = $("metodo").value;
  const editing = activeExercise?.id ? activeExercise : null;
  $("salvar-titulo").textContent = editing ? "Editar exercício salvo" : "Salvar exercício";
  $("salvar-descricao").textContent = methodTitles[method] + " · Neste computador";
  showSaveSummary(formInputs());
  if (!resumeSaveDetails) {
    $("salvar-nome").value = editing?.nome ?? "";
    $("form-salvar").elements.tipo.value = editing?.tipo ?? "exercicio";
    $("salvar-referencia").value = editing?.referencia ?? "";
    $("salvar-nota").value = editing?.nota ?? "";
    $("salvar-opcoes").open = false;
  }
  resumeSaveDetails = false;
  $("salvar-novo").hidden = !editing;
  $("salvar-confirmar").textContent = editing ? "Salvar alterações" : "Salvar exercício";
  $("salvar-erro").hidden = true;
  $("dialogo-salvar").showModal();
  $("salvar-nome").focus();
}

async function saveExercise(asNew) {
  if ($("salvar-confirmar").disabled) return;
  const name = $("salvar-nome");
  if (!name.value.trim()) {
    $("salvar-erro").textContent = "Dê um nome para encontrar o exercício depois.";
    $("salvar-erro").hidden = false;
    name.focus();
    return;
  }
  const method = $("metodo").value;
  const inputs = formInputs();
  const editing = activeExercise?.id;
  const data = {
    metodo: method,
    tipo: $("form-salvar").elements.tipo.value,
    nome: name.value,
    referencia: $("salvar-referencia").value,
    nota: $("salvar-nota").value,
    // formInputs só traz os campos visíveis, que são os do método atual.
    campos: Object.fromEntries(Object.keys(exerciseDefaults)
      .filter(key => key in inputs)
      .map(key => [key, inputs[key]])),
  };
  if (editing && !asNew) data.id = editing;
  if (asNew && data.nome.trim() === activeExercise.nome) {
    const names = new Set(saved.filter(item => item.metodo === method).map(item => item.nome));
    // Tiro o "(cópia N)" do nome para a cópia de uma cópia virar "(cópia 2)", e não "(cópia) (cópia)".
    const base = activeExercise.nome.replace(/ \(cópia(?: \d+)?\)$/, "");
    let copy = 1;
    do {
      const suffix = copy === 1 ? " (cópia)" : " (cópia " + copy + ")";
      data.nome = base.slice(0, name.maxLength - suffix.length) + suffix;
      copy += 1;
    } while (names.has(data.nome));
  }

  const buttons = ["salvar-confirmar", "salvar-novo", "salvar-cancelar", "revisar-campos"].map($);
  buttons.forEach(button => { button.disabled = true; });
  try {
    const result = await postCalculation("/api/exercicios/salvar", data);
    saved = result.exercicios;
    showSavedError("");
    $("dialogo-salvar").close();
    markSaved(result.exercicio.id, asNew ? "Cópia salva." : "Exercício salvo.");
  } catch (error) {
    $("salvar-erro").textContent = error instanceof TypeError
      ? "Não foi possível conectar à calculadora. Confira se o servidor Python continua aberto."
      : error.message;
    $("salvar-erro").hidden = false;
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

$("salvar-exercicio").addEventListener("click", openSaveDialog);
$("revisar-campos").addEventListener("click", () => {
  resumeSaveDetails = true;
  $("dialogo-salvar").close();
  $("funcao").focus();
});
$("dialogo-salvar").addEventListener("cancel", event => {
  if ($("salvar-confirmar").disabled) event.preventDefault();
});
$("salvar-cancelar").addEventListener("click", () => $("dialogo-salvar").close());
$("form-salvar").addEventListener("input", () => { $("salvar-erro").hidden = true; });
$("salvar-novo").addEventListener("click", () => saveExercise(true));
$("form-salvar").addEventListener("submit", event => {
  event.preventDefault();
  saveExercise(false);
});

$("excluir-exercicio").addEventListener("click", () => {
  const exercise = activeExercise;
  if (!exercise?.id) return;
  $("excluir-titulo").textContent = exercise.tipo === "exemplo" ? "Excluir exemplo?" : "Excluir exercício?";
  $("excluir-descricao").textContent =
    `“${exercise.nome}” sai da lista de salvos. Os dados preenchidos no formulário continuam na tela.`;
  $("excluir-erro").hidden = true;
  $("dialogo-excluir").showModal();
  $("excluir-cancelar").focus();
});
$("excluir-cancelar").addEventListener("click", () => $("dialogo-excluir").close());
$("dialogo-excluir").addEventListener("cancel", event => {
  if ($("excluir-confirmar").disabled) event.preventDefault();
});
$("form-excluir").addEventListener("submit", async event => {
  event.preventDefault();
  const exercise = activeExercise;
  const button = $("excluir-confirmar");
  if (button.disabled) return;
  button.disabled = true;
  $("excluir-cancelar").disabled = true;
  try {
    const result = await postCalculation("/api/exercicios/excluir", {id: exercise.id});
    saved = result.exercicios;
    $("dialogo-excluir").close();
    markSaved(null, "Exercício excluído. Os dados continuam no formulário.");
  } catch (error) {
    $("excluir-erro").textContent = error instanceof TypeError
      ? "Não foi possível conectar à calculadora. Confira se o servidor Python continua aberto."
      : error.message;
    $("excluir-erro").hidden = false;
  } finally {
    button.disabled = false;
    $("excluir-cancelar").disabled = false;
  }
});

const mobileMethods = $("metodo-movel");
for (const item of $("metodos").children) {
  if (item.classList.contains("nav-group")) {
    const group = document.createElement("optgroup");
    group.label = item.textContent;
    mobileMethods.append(group);
  } else {
    const method = item.dataset.metodo;
    mobileMethods.lastElementChild.append(new Option(methodTitles[method], method));
  }
}
mobileMethods.addEventListener("change", event => switchMethod(event.target.value));

chooseMethod("bissecao");
loadCatalog();

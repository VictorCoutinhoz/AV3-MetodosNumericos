"use strict";

const namespaceQuadro = "http://www.w3.org/1998/Math/MathML";
const precedenciaQuadro = {"+": 1, "-": 1, "−": 1, "*": 2, "×": 2, "/": 2, "^": 4};

function noDoQuadro(tag, ...conteudo) {
  const no = document.createElementNS(namespaceQuadro, tag);
  no.append(...conteudo);
  return no;
}

function delimitadoNoQuadro(conteudo, esquerda = "(", direita = ")") {
  return noDoQuadro("mrow", noDoQuadro("mo", esquerda), conteudo, noDoQuadro("mo", direita));
}

function semParentesesDoQuadro(no) {
  return no.localName === "mrow" && no.children.length === 3 &&
    no.firstElementChild.textContent === "(" && no.lastElementChild.textContent === ")"
    ? no.children[1] : no;
}

function numeroDoQuadro(texto) {
  const [base, expoente] = texto.toLowerCase().split("e");
  if (expoente === undefined) return noDoQuadro("mn", base);

  const valor = Number(expoente.replace("−", "-"));
  const digitos = noDoQuadro("mn", String(Math.abs(valor)));
  const pot = valor < 0 ? noDoQuadro("mrow", noDoQuadro("mo", "−"), digitos) : digitos;
  return noDoQuadro("mrow", noDoQuadro("mn", base), noDoQuadro("mo", "·"),
                    noDoQuadro("msup", noDoQuadro("mn", "10"), pot));
}

function simboloDoQuadro(nome) {
  const indice = nome.match(/^([fpkwyt])(\d+)$/);
  if (indice) return noDoQuadro("msub", noDoQuadro("mi", indice[1]), noDoQuadro("mn", indice[2]));
  if (nome.endsWith("′")) {
    return noDoQuadro("msup", simboloDoQuadro(nome.slice(0, -1)), noDoQuadro("mo", "′"));
  }
  if (nome === "pi") return noDoQuadro("mi", "π");
  if (nome.length === 1) return noDoQuadro("mi", nome);
  if (["sin", "sen", "cos", "tan", "log", "ln"].includes(nome)) {
    const funcao = noDoQuadro("mi", {sin: "sen", log: "ln"}[nome] || nome);
    funcao.setAttribute("mathvariant", "normal");
    return funcao;
  }
  return noDoQuadro("mtext", nome);
}

function chamadaDoQuadro(nome, argumentos) {
  if (argumentos.length === 1) {
    const [argumento] = argumentos;
    if (nome === "sqrt") {
      const antes = noDoQuadro("mspace");
      antes.setAttribute("width", "0.14em");
      antes.setAttribute("height", "0.55em");
      const depois = noDoQuadro("mspace");
      depois.setAttribute("width", "0.12em");
      return noDoQuadro("msqrt", antes, semParentesesDoQuadro(argumento), depois);
    }
    if (nome === "exp") return noDoQuadro("msup", noDoQuadro("mi", "e"), semParentesesDoQuadro(argumento));
    if (nome === "abs") return delimitadoNoQuadro(semParentesesDoQuadro(argumento), "|", "|");
  }
  const lista = noDoQuadro("mrow");
  argumentos.forEach((argumento, indice) => {
    if (indice) lista.append(noDoQuadro("mo", ","));
    lista.append(argumento);
  });
  return noDoQuadro("mrow", simboloDoQuadro(nome), noDoQuadro("mo", "\u2061"), delimitadoNoQuadro(lista));
}

function expressaoDoQuadro(texto) {
  // O quadro recebe expressões canônicas e contas geradas pelo aplicativo. Só a apresentação é analisada aqui.
  const tokens = texto.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+−]?\d+)?|[A-Za-z_]\w*′?|[^\s]/g) || [];
  let posicao = 0;

  function consumir(token) {
    if (tokens[posicao] !== token) return false;
    posicao++;
    return true;
  }

  function exigir(token) {
    if (!consumir(token)) throw new SyntaxError("Esperado " + token);
  }

  function atomo() {
    if (consumir("(")) {
      const conteudo = ler();
      exigir(")");
      return delimitadoNoQuadro(conteudo);
    }
    const token = tokens[posicao++];
    if (/^(?:\d|\.\d)/.test(token ?? "")) return numeroDoQuadro(token);
    if (!/^[A-Za-z_]/.test(token ?? "")) throw new SyntaxError("Símbolo inesperado no quadro");

    if (consumir("(")) {
      const argumentos = [ler()];
      while (consumir(",")) argumentos.push(ler());
      exigir(")");
      return chamadaDoQuadro(token, argumentos);
    }
    const simbolo = simboloDoQuadro(token);
    if (!consumir("[")) return simbolo;
    const indice = ler();
    exigir("]");
    return noDoQuadro("msub", simbolo, indice);
  }

  function ler(minimo = 1) {
    const inicial = tokens[posicao];
    let esquerda;
    if (consumir("+") || consumir("-") || consumir("−")) {
      esquerda = noDoQuadro("mrow", noDoQuadro("mo", inicial === "+" ? "+" : "−"), ler(3));
    } else {
      esquerda = atomo();
    }

    for (let op = tokens[posicao]; precedenciaQuadro[op] >= minimo; op = tokens[posicao]) {
      posicao++;
      const nivel = precedenciaQuadro[op];
      const direita = ler(nivel + (op === "^" ? 0 : 1));
      if (op === "/") {
        esquerda = noDoQuadro("mfrac", semParentesesDoQuadro(esquerda), semParentesesDoQuadro(direita));
      } else if (op === "^") {
        esquerda = noDoQuadro("msup", esquerda, semParentesesDoQuadro(direita));
      } else {
        const operador = {"-": "−", "*": "·", "×": "·"}[op] || op;
        esquerda = noDoQuadro("mrow", esquerda, noDoQuadro("mo", operador), direita);
      }
    }
    return esquerda;
  }

  const resultado = ler();
  if (posicao !== tokens.length) throw new SyntaxError("Expressão incompleta no quadro");
  return resultado;
}

function formatarNotacaoDoQuadro(texto) {
  const fragmento = document.createDocumentFragment();
  if (!/[=≈]/.test(texto)) {
    fragmento.append(texto);
    return fragmento;
  }

  const observacao = " (valor inicial informado)";
  const temObservacao = texto.endsWith(observacao);
  const conta = temObservacao ? texto.slice(0, -observacao.length) : texto;
  for (const trecho of conta.split(/(\s·\s|[=≈])/)) {
    const parte = trecho.trim();
    if (!parte) continue;
    if (fragmento.childNodes.length) fragmento.append(" ");
    try {
      const no = /^[=≈·]$/.test(parte) ? noDoQuadro("mo", parte) : expressaoDoQuadro(parte);
      fragmento.append(noDoQuadro("math", no));
    } catch (erro) {
      if (!(erro instanceof SyntaxError) && !(erro instanceof RangeError)) throw erro;
      fragmento.append(parte);
    }
  }
  if (temObservacao) fragmento.append(observacao);
  return fragmento;
}

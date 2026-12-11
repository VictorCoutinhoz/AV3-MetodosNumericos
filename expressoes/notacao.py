"""Exibe expressões em MathML sem participar dos cálculos numéricos."""
import ast
from xml.etree import ElementTree as ET

from .funcoes import analisar


def _token(tag, texto):
    no = ET.Element(tag)
    no.text = texto
    return no


def _grupo(tag, *filhos):
    no = ET.Element(tag)
    no.extend(filhos)
    return no


def _delimitar(conteudo, esquerda="(", direita=")"):
    return _grupo("mrow", _token("mo", esquerda), conteudo, _token("mo", direita))


def _termos(no, sinal=1):
    if isinstance(no, ast.UnaryOp):
        yield from _termos(no.operand, -sinal if isinstance(no.op, ast.USub) else sinal)
    elif isinstance(no, ast.BinOp) and isinstance(no.op, (ast.Add, ast.Sub)):
        yield from _termos(no.left, sinal)
        yield from _termos(no.right, -sinal if isinstance(no.op, ast.Sub) else sinal)
    else:
        yield sinal, no


def _fatores(no, fatores):
    if isinstance(no, ast.UnaryOp):
        sinal = _fatores(no.operand, fatores)
        return -sinal if isinstance(no.op, ast.USub) else sinal
    if isinstance(no, ast.BinOp) and isinstance(no.op, ast.Mult):
        return _fatores(no.left, fatores) * _fatores(no.right, fatores)
    if not (isinstance(no, ast.Constant) and no.value == 1):
        fatores.append(no)
    return 1


def _separador_produto(fator):
    # A justaposição de números ou de uma fração pode parecer outro valor.
    if isinstance(fator, ast.BinOp):
        if isinstance(fator.op, ast.Div):
            return "·"
        if isinstance(fator.op, ast.Pow):
            return _separador_produto(fator.left)
    return "·" if isinstance(fator, ast.Constant) else "\u2062"


def _fator(no):
    if isinstance(no, ast.Constant):
        return _token("mn", str(no.value))
    if isinstance(no, ast.Name):
        return _token("mi", "π" if no.id == "pi" else no.id)
    if isinstance(no, ast.Call):
        funcao = no.func.id
        argumento = _expressao(no.args[0])
        if funcao == "exp":
            return _grupo("msup", _token("mi", "e"), argumento)
        if funcao == "sqrt":
            return _grupo("msqrt", argumento)
        if funcao == "abs":
            return _delimitar(argumento, "|", "|")
        nome = _token("mi", {"log": "ln", "sin": "sen"}.get(funcao, funcao))
        nome.set("mathvariant", "normal")
        return _grupo("mrow", nome, _token("mo", "\u2061"), _delimitar(argumento))
    if isinstance(no.op, ast.Div):
        return _grupo("mfrac", _expressao(no.left), _expressao(no.right))
    if isinstance(no.op, ast.Pow):
        base = _expressao(no.left)
        base_e_exponencial = isinstance(no.left, ast.Call) and no.left.func.id == "exp"
        if isinstance(no.left, (ast.UnaryOp, ast.BinOp)) or base_e_exponencial:
            base = _delimitar(base)
        return _grupo("msup", base, _expressao(no.right))
    return _delimitar(_expressao(no))


def _expressao(no):
    linha = ET.Element("mrow")
    for sinal, termo in _termos(no):
        fatores = []
        sinal *= _fatores(termo, fatores)
        if sinal < 0:
            linha.append(_token("mo", "−"))
        elif len(linha):
            linha.append(_token("mo", "+"))

        if not fatores:
            linha.append(_token("mn", "1"))
        for indice, fator in enumerate(fatores):
            if indice:
                linha.append(_token("mo", _separador_produto(fator)))
            linha.append(_fator(fator))
    return linha


def _equacao_mathml(expressao, variaveis, *prefixo):
    termos = _expressao(analisar(expressao, variaveis))
    math = _grupo("math", _grupo("mrow", *prefixo, _token("mo", "="), *termos))
    math.set("xmlns", "http://www.w3.org/1998/Math/MathML")
    return ET.tostring(math, encoding="unicode")


def derivada_mathml(expressao):
    """Formata a expressão simbólica já calculada como f′(x) em MathML."""
    return _equacao_mathml(
        expressao, ("x",),
        _grupo("msup", _token("mi", "f"), _token("mo", "′")),
        _token("mo", "\u2061"),
        _delimitar(_token("mi", "x")),
    )


def solucao_mathml(expressao):
    return _equacao_mathml(
        expressao, ("t",), _token("mi", "y"), _token("mo", "\u2061"),
        _delimitar(_token("mi", "t")),
    )


def valor_inicial_mathml(expressao, indice):
    return _equacao_mathml(
        expressao, (), _grupo("msub", _token("mi", "w"), _token("mn", str(indice))),
    )


def _numero(texto):
    # Usa o sinal de menos tipográfico, como no resto das fórmulas.
    if texto.startswith("-"):
        return _grupo("mrow", _token("mo", "−"), _token("mn", texto[1:]))
    return _token("mn", texto)


def _valor_numerico_mathml(indice, valor, *meio):
    math = _grupo("math", _grupo(
        "mrow",
        _grupo("msub", _token("mi", "w"), _token("mn", str(indice))),
        *meio,
        _token("mo", "≈"),
        _numero(valor),
    ))
    math.set("xmlns", "http://www.w3.org/1998/Math/MathML")
    return ET.tostring(math, encoding="unicode")


def valor_exato_mathml(indice, tempo, valor):
    """Escreve wᵢ = y(tᵢ) ≈ valor, mostrando que o valor veio da solução exata."""
    return _valor_numerico_mathml(
        indice, valor,
        _token("mo", "="), _token("mi", "y"), _token("mo", "⁡"), _delimitar(_numero(tempo)),
    )


def valor_aproximado_mathml(indice, valor):
    """Escreve wᵢ ≈ valor, para os valores calculados com Runge-Kutta."""
    return _valor_numerico_mathml(indice, valor)

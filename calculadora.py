"""Converte os campos da interface e reutiliza os algoritmos do projeto."""
import math
import re

from expressoes.derivada import calcular_derivada
from expressoes.funcoes import ler_funcao, ler_valor
from expressoes.notacao import derivada_mathml, solucao_mathml, valor_inicial_mathml
from metodos.adams_bashforth_4ordem import adams_bashforth_4ordem
from metodos.bissecao import bissecao
from metodos.euler import euler
from metodos.euler_modificado import euler_modificado
from metodos.newton import newton
from metodos.ponto_medio import ponto_medio
from metodos.runge_kutta_4ordem import runge_kutta_4ordem
from metodos.runge_kutta_sistemas import runge_kutta_sistemas


METODOS = {
    "bissecao": ("Bisseção", bissecao),
    "newton": ("Newton", newton),
    "euler": ("Euler", euler),
    "ponto_medio": ("Ponto médio", ponto_medio),
    "euler_modificado": ("Euler modificado", euler_modificado),
    "rk4": ("Runge-Kutta · 4ª ordem", runge_kutta_4ordem),
    "sistemas": ("Runge-Kutta · sistemas", runge_kutta_sistemas),
    "adams": ("Adams-Bashforth · 4ª ordem", adams_bashforth_4ordem),
}
MAX_PASSOS = 5000


def normalizar(expressao):
    texto = str(expressao).strip()
    if not texto or len(texto) > 2000:
        raise ValueError("Informe uma expressão com até 2000 caracteres.")
    for antes, depois in {"−": "-", "–": "-", "×": "*", "·": "*", "π": "pi",
                          "²": "^2", "³": "^3", "⁴": "^4"}.items():
        texto = texto.replace(antes, depois)
    texto = re.sub(r"√\s*\(", "sqrt(", texto)
    texto = re.sub(r"√\s*([a-zA-Z]\w*|\d+(?:\.\d+)?)", r"sqrt(\1)", texto)
    texto = re.sub(r"(?<=\d)[ \t]*(?=\()", "*", texto)
    texto = re.sub(r"(?<=\))[ \t]*(?=[(a-zA-Z0-9])", "*", texto)
    return texto


def valor(entrada):
    return ler_valor(normalizar(entrada).replace(",", "."))


def inteiro(entrada, nome, limite=MAX_PASSOS):
    v = valor(entrada)
    if v != int(v) or not 1 <= v <= limite:
        raise ValueError(f"{nome} deve ser inteiro entre 1 e {limite}.")
    return int(v)


def _separar_valores(entrada):
    # O ponto e vírgula separa valores; vírgulas decimais continuam válidas.
    texto = str(entrada).strip()
    return texto.split(";") if ";" in texto else texto.split(",")


def lista_valores(entrada):
    return [valor(parte) for parte in _separar_valores(entrada)]


def derivar(dados):
    if not isinstance(dados, dict):
        raise ValueError("Envie a função para calcular a derivada.")
    _, expressao = calcular_derivada(normalizar(dados.get("funcao", "")))
    return {"derivada": expressao, "mathml": derivada_mathml(expressao)}


def notacao_adams(dados):
    if not isinstance(dados, dict):
        raise ValueError("Informe as expressões para exibir a notação.")
    exata = dados.get("exata")
    alfa = dados.get("alfa")
    iniciais = dados.get("iniciais")
    if any(texto is not None and not isinstance(texto, str) for texto in (exata, alfa, iniciais)):
        raise ValueError("As expressões devem ser textos.")

    partes = _separar_valores(iniciais) if iniciais and iniciais.strip() else []
    if partes and len(partes) != 3:
        raise ValueError("Informe os três valores iniciais.")
    valores = [(0, alfa)] if alfa and alfa.strip() else []
    valores.extend(enumerate(partes, start=1))
    return {
        "exata": solucao_mathml(normalizar(exata)) if exata and exata.strip() else None,
        "iniciais": [valor_inicial_mathml(normalizar(parte).replace(",", "."), indice)
                     for indice, parte in valores],
    }


def calcular(dados):
    if not isinstance(dados, dict):
        raise ValueError("Envie os campos do formulário.")
    chave = dados.get("metodo")
    if chave not in METODOS:
        raise ValueError("Selecione um método válido.")
    nome, metodo = METODOS[chave]
    expressao = normalizar(dados.get("funcao", ""))
    historico, detalhes = [], {}
    resposta = {"metodo": nome, "detalhes": detalhes, "linhas": historico}

    if chave in ("bissecao", "newton"):
        funcao = ler_funcao(expressao)
        criterio = dados.get("criterio", "tolerancia")
        if criterio not in ("tolerancia", "iteracoes"):
            raise ValueError("Selecione um critério de parada válido.")
        fixas = criterio == "iteracoes"
        tolerancia = 1e-6 if fixas else valor(dados.get("tolerancia", "10^-6"))
        if tolerancia <= 0:
            raise ValueError("A tolerância deve ser positiva.")
        limite = inteiro(dados.get("iteracoes", "3") if fixas else dados.get("limite", "1000"),
                         "O número de iterações")
        if chave == "bissecao":
            a, b = valor(dados.get("a", "")), valor(dados.get("b", ""))
            resultado = metodo(funcao, a, b, tolerancia, limite, historico,
                               iteracoes_fixas=fixas)
            resposta["colunas"] = ["i", "a", "b", "pᵢ", "f(pᵢ)", "(b − a)/2"]
            resposta["linhas"] = [list(linha) + [(linha[2]-linha[1])/2] for linha in historico]
            detalhes["intervalo"] = [a, b]
        else:
            p0 = valor(dados.get("p0", ""))
            derivada, texto = calcular_derivada(expressao)
            resultado = metodo(funcao, derivada, p0, tolerancia, limite, historico,
                               iteracoes_fixas=fixas)
            resposta["colunas"] = ["i", "p anterior", "pᵢ", "f(pᵢ)", "|pᵢ − pᵢ₋₁|"]
            resposta["linhas"] = [list(linha) + [abs(linha[2]-linha[1])] for linha in historico]
            detalhes["derivada"] = texto
        residuo = funcao(resultado)
        estado = "exata" if residuo == 0 else ("iteracoes" if fixas else "convergiu")
        detalhes.update(criterio=criterio, tolerancia=None if fixas else tolerancia,
                        iteracoes=len(historico), solicitadas=limite, residuo=residuo)
        resposta.update(resultado=[resultado], rotulos=[f"p{len(historico)}" if historico else "Raiz"],
                         estado=estado, expressao=expressao)
        return resposta

    a, b = valor(dados.get("a", "")), valor(dados.get("b", ""))
    h = valor(dados.get("h", ""))
    if a >= b or h <= 0:
        raise ValueError("Use a < b e um passo h positivo.")
    quantidade = (b-a)/h
    if not math.isfinite(quantidade) or not 1 <= quantidade <= MAX_PASSOS:
        raise ValueError(f"Escolha h para obter entre 1 e {MAX_PASSOS} passos.")
    n = round(quantidade)
    if not math.isclose(quantidade, n, rel_tol=0, abs_tol=1e-9):
        raise ValueError("O passo h deve dividir o intervalo em partes iguais.")
    if chave == "sistemas":
        expressoes = [linha.strip() for linha in expressao.splitlines() if linha.strip()]
        m = len(expressoes)
        if not 1 <= m <= 20:
            raise ValueError("Informe entre 1 e 20 equações, uma por linha.")
        variaveis = tuple(f"y{j+1}" for j in range(m))
        funcoes = [ler_funcao(texto, ("t", *variaveis)) for texto in expressoes]
        alfa = [valor(dados.get("alfa", ""))] if m == 1 else lista_valores(dados.get("alfa", ""))
        resultado = metodo(funcoes, a, b, alfa, n, historico)
        resposta["colunas"] = ["i", "t", *variaveis]
        rotulos = [f"{v}({b:g})" for v in variaveis]
    else:
        funcao = ler_funcao(expressao, ("t", "y"))
        alfa = valor(dados.get("alfa", ""))
        if chave == "adams":
            iniciais = str(dados.get("iniciais", "")).strip()
            resultado = metodo(funcao, a, b, alfa, n, historico,
                               lista_valores(iniciais) if iniciais else None)
        else:
            resultado = metodo(funcao, a, b, alfa, n, historico)
        resultado = [resultado]
        resposta["colunas"] = ["i", "t", "y ≈ w"]
        rotulos = [f"y({b:g})"]
    detalhes.update(passos=n, h=(b-a)/n, intervalo=[a, b])
    resposta.update(resultado=resultado, rotulos=rotulos, estado="concluido", expressao=expressao)
    return resposta

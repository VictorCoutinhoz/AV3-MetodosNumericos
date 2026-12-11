"""Converte os campos da interface e reutiliza os algoritmos do projeto."""
import ast
import math
import re

from expressoes.derivada import calcular_derivada
from expressoes.funcoes import analisar, ler_funcao, ler_valor
from expressoes.notacao import (derivada_mathml, solucao_mathml, valor_aproximado_mathml,
                                valor_exato_mathml, valor_inicial_mathml)
from metodos.adams_bashforth_4ordem import adams_bashforth_4ordem
from metodos.bissecao import bissecao, meia_largura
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


def normalizar(expressao, *, decimal_com_virgula=False):
    texto = str(expressao).strip()
    if not texto or len(texto) > 2000:
        raise ValueError("Informe uma expressão com até 2000 caracteres.")
    if decimal_com_virgula:
        texto = texto.replace(",", ".")
    for antes, depois in {"−": "-", "–": "-", "×": "*", "·": "*", "π": "pi",
                          "²": "^2", "³": "^3", "⁴": "^4"}.items():
        texto = texto.replace(antes, depois)
    texto = re.sub(r"√\s*\(", "sqrt(", texto)
    texto = re.sub(r"√\s*([a-zA-Z]\w*|\d+(?:\.\d+)?)", r"sqrt(\1)", texto)
    texto = re.sub(r"(?<=\d)[ \t]*(?=\(|pi\b)", "*", texto)
    texto = re.sub(r"(?<=\))[ \t]*(?=[(a-zA-Z0-9])", "*", texto)
    return texto


def valor(entrada):
    return ler_valor(normalizar(entrada, decimal_com_virgula=True))


def inteiro(entrada, nome, limite=MAX_PASSOS):
    v = valor(entrada)
    if v != int(v) or not 1 <= v <= limite:
        raise ValueError(f"{nome} deve ser inteiro entre 1 e {limite}.")
    return int(v)


def particao_edo(dados):
    a, b = valor(dados.get("a", "")), valor(dados.get("b", ""))
    h = valor(dados.get("h", ""))
    if a >= b or h <= 0:
        raise ValueError("Use a < b e um passo h positivo.")
    quantidade = (b-a)/h
    n = round(quantidade) if math.isfinite(quantidade) else 0
    if not 1 <= n <= MAX_PASSOS:
        raise ValueError(f"Escolha h para obter entre 1 e {MAX_PASSOS} passos.")
    if not math.isclose(quantidade, n, rel_tol=0, abs_tol=1e-9):
        raise ValueError("O passo h deve dividir o intervalo em partes iguais.")
    return a, b, n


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

    inicio = _inicio_adams(dados)
    tem_exata = bool(exata and exata.strip())
    valores = [(0, alfa)] if alfa and alfa.strip() else []
    linhas = [valor_inicial_mathml(normalizar(parte, decimal_com_virgula=True), indice)
              for indice, parte in valores]
    if inicio == "informar":
        partes = _separar_valores(iniciais) if iniciais and iniciais.strip() else []
        if partes and len(partes) != 3:
            raise ValueError("Informe os três valores iniciais.")
        linhas += [valor_inicial_mathml(normalizar(parte, decimal_com_virgula=True), indice)
                   for indice, parte in enumerate(partes, start=1)]
    elif inicio == "exata" and tem_exata:
        # Mostra de onde sai cada valor: w₁ = y(a + h), w₂ = y(a + 2h), w₃ = y(a + 3h).
        try:
            funcao, a, h = _solucao_exata(exata), valor(dados.get("a", "")), valor(dados.get("h", ""))
        except (ValueError, ArithmeticError):
            # A prévia aparece durante a digitação; o cálculo é que aponta os erros.
            funcao = None
        if funcao is not None and h > 0:
            for indice in (1, 2, 3):
                t = a + indice*h
                y = _avaliar_exata(funcao, t)
                if y is not None:
                    linhas.append(valor_exato_mathml(indice, f"{t:.10g}", f"{y:.10g}"))
    elif inicio == "rk4" and valores:
        # Faz os mesmos três passos de RK4 que o Adams fará ao calcular.
        historico = []
        try:
            funcao = ler_funcao(normalizar(dados.get("funcao", "")), ("t", "y"))
            a, h, w0 = valor(dados.get("a", "")), valor(dados.get("h", "")), valor(alfa)
            runge_kutta_4ordem(funcao, a, a + 3*h, w0, 3, historico)
        except (ValueError, ArithmeticError, RecursionError):
            # A prévia aparece durante a digitação; o cálculo é que aponta os erros.
            historico = []
        linhas += [valor_aproximado_mathml(indice, f"{w:.10g}") for indice, _, w in historico[1:]]
    return {
        "exata": solucao_mathml(normalizar(exata)) if tem_exata else None,
        "iniciais": linhas,
    }


INICIOS_ADAMS = ("rk4", "exata", "informar")


def _solucao_exata(texto):
    # Devolve y(t) como função, ou None se o campo estiver vazio.
    if not isinstance(texto, str) or not texto.strip():
        return None
    try:
        return ler_funcao(normalizar(texto), ("t",))
    except ValueError as erro:
        raise ValueError(f"Confira a solução exata y(t): {erro}") from None


def _avaliar_exata(exata, t):
    try:
        resultado = exata(t)
    except (ValueError, ArithmeticError):
        return None
    return resultado if math.isfinite(resultado) else None


def _conferir_condicao_inicial(exata, a, alfa):
    ya = _avaliar_exata(exata, a)
    if ya is None or not math.isclose(ya, alfa, rel_tol=1e-6, abs_tol=1e-9):
        obtido = "não pode ser calculada" if ya is None else f"vale {ya:.10g}"
        raise ValueError(f"A solução exata não confere com a condição inicial: y({a:g}) {obtido}, "
                         f"mas y(a) = {alfa:g}. Corrija y(t) ou apague esse campo.")


def _inicio_adams(dados):
    # Exercícios salvos antes do seletor só tinham o campo iniciais.
    inicio = dados.get("inicio") or ("informar" if str(dados.get("iniciais", "")).strip() else "rk4")
    if inicio not in INICIOS_ADAMS:
        raise ValueError("Escolha como obter w₁, w₂ e w₃.")
    return inicio


def _iniciais_adams(inicio, dados, exata, a, h):
    if inicio == "rk4":
        return None
    if inicio == "exata":
        if exata is None:
            raise ValueError("Informe a solução exata y(t) para obter w₁, w₂ e w₃ a partir dela.")
        valores = [_avaliar_exata(exata, a + i*h) for i in (1, 2, 3)]
        if None in valores:
            raise ValueError("A solução exata não pode ser calculada em a + h, a + 2h ou a + 3h.")
        return valores
    texto = str(dados.get("iniciais", "")).strip()
    if not texto:
        raise ValueError("Informe os valores w₁; w₂; w₃ ou escolha outra forma de obtê-los.")
    return lista_valores(texto)


def _expressoes_canonicas(expressoes, variaveis):
    try:
        return [ast.unparse(analisar(texto, variaveis)).replace("**", "^") for texto in expressoes]
    except RecursionError:
        return expressoes


def _expressoes_do_sistema(expressao):
    expressoes = [linha.strip() for linha in expressao.splitlines() if linha.strip()]
    if not 1 <= len(expressoes) <= 20:
        raise ValueError("Informe entre 1 e 20 equações, uma por linha.")
    return expressoes, tuple(f"y{i+1}" for i in range(len(expressoes)))


def notacao_funcao(dados):
    if not isinstance(dados, dict) or not isinstance(dados.get("funcao"), str):
        raise ValueError("Informe a função como texto.")
    chave = dados.get("metodo")
    if chave not in METODOS:
        raise ValueError("Selecione um método válido.")

    try:
        expressao = normalizar(dados["funcao"])
        if chave == "sistemas":
            expressoes, componentes = _expressoes_do_sistema(expressao)
            variaveis = ("t", *componentes)
            prefixos = [f"{nome}′" for nome in componentes]
        else:
            expressoes = [expressao]
            variaveis = ("x",) if chave in ("bissecao", "newton") else ("t", "y")
            prefixos = [f"f({', '.join(variaveis)})"]
        canonicas = _expressoes_canonicas(expressoes, variaveis)
    except ValueError:
        # O formulário pode pedir a prévia no meio da digitação.
        return {"linhas": []}

    return {"linhas": [f"{prefixo} = {texto}" for prefixo, texto in zip(prefixos, canonicas)]}


def _registrar_quadro(resposta, etapas, expressoes, variaveis):
    if etapas is not None:
        resposta["quadro"] = {
            "expressoes": _expressoes_canonicas(expressoes, variaveis),
            "etapas": etapas,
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
    etapas = [] if dados.get("quadro") is True else None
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
                               iteracoes_fixas=fixas, quadro=etapas)
            resposta["colunas"] = ["i", "a", "b", "pᵢ", "f(pᵢ)", "(b − a)/2"]
            resposta["linhas"] = [list(linha) + [meia_largura(linha[1], linha[2])] for linha in historico]
            detalhes["intervalo"] = [a, b]
            _registrar_quadro(resposta, etapas, [expressao], ("x",))
        else:
            p0 = valor(dados.get("p0", ""))
            derivada, texto = calcular_derivada(expressao)
            resultado = metodo(funcao, derivada, p0, tolerancia, limite, historico,
                               iteracoes_fixas=fixas, quadro=etapas)
            _registrar_quadro(resposta, etapas, [expressao, texto], ("x",))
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

    a, b, n = particao_edo(dados)
    if chave == "sistemas":
        expressoes, variaveis = _expressoes_do_sistema(expressao)
        m = len(expressoes)
        funcoes = [ler_funcao(texto, ("t", *variaveis)) for texto in expressoes]
        alfa = [valor(dados.get("alfa", ""))] if m == 1 else lista_valores(dados.get("alfa", ""))
        resultado = metodo(funcoes, a, b, alfa, n, historico, quadro=etapas)
        _registrar_quadro(resposta, etapas, expressoes, ("t", *variaveis))
        resposta["colunas"] = ["i", "t", *variaveis]
        rotulos = [f"{v}({b:g})" for v in variaveis]
    else:
        funcao = ler_funcao(expressao, ("t", "y"))
        alfa = valor(dados.get("alfa", ""))
        resposta["colunas"] = ["i", "t", "y ≈ w"]
        if chave == "adams":
            inicio = _inicio_adams(dados)
            exata = _solucao_exata(dados.get("exata"))
            if exata is not None:
                _conferir_condicao_inicial(exata, a, alfa)
            iniciais = _iniciais_adams(inicio, dados, exata, a, (b-a)/n)
            resultado = metodo(funcao, a, b, alfa, n, historico, iniciais, quadro=etapas)
            detalhes["inicio"] = inicio
            resposta["inicio"] = inicio
            if exata is not None:
                # Fica fora de linhas porque o quadro lê cada linha como (i, t, w).
                comparacao = []
                for _, t, w in historico:
                    y = _avaliar_exata(exata, t)
                    erro = None if y is None else abs(y - w)
                    comparacao.append([y, erro if erro is not None and math.isfinite(erro) else None])
                resposta["comparacao"] = comparacao
                resposta["colunas"] += ["y(t)", "|y(t) − w|"]
        else:
            resultado = metodo(funcao, a, b, alfa, n, historico, quadro=etapas)
        _registrar_quadro(resposta, etapas, [expressao], ("t", "y"))
        resultado = [resultado]
        rotulos = [f"y({b:g})"]
    detalhes.update(passos=n, h=(b-a)/n, intervalo=[a, b])
    resposta.update(resultado=resultado, rotulos=rotulos, estado="concluido", expressao=expressao)
    return resposta

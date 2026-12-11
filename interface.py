"""Execute python interface.py para abrir a calculadora no navegador."""
import argparse
import json
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from calculadora import calcular, derivar, notacao_adams, notacao_funcao
from meus_exercicios import excluir, listar, salvar


WEB = Path(__file__).resolve().parent / "web"
ARQUIVOS = {"/": ("index.html", "text/html"),
            "/style.css": ("style.css", "text/css"),
            "/app.js": ("app.js", "text/javascript"),
            "/quadro.js": ("quadro.js", "text/javascript"),
            "/notacao-quadro.js": ("notacao-quadro.js", "text/javascript"),
            "/exercicios.json": ("exercicios.json", "application/json"),
            "/favicon.svg": ("favicon.svg", "image/svg+xml")}
OPERACOES = {"/api/calcular": calcular, "/api/derivar": derivar,
             "/api/notacao-adams": notacao_adams, "/api/notacao-funcao": notacao_funcao,
             "/api/exercicios/salvar": salvar, "/api/exercicios/excluir": excluir}


class InterfaceHandler(BaseHTTPRequestHandler):
    def responder(self, status, conteudo, tipo):
        self.send_response(status)
        self.send_header("Content-Type", tipo + "; charset=utf-8")
        self.send_header("Content-Length", str(len(conteudo)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(conteudo)

    def json(self, status, dados):
        conteudo = json.dumps(dados, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.responder(status, conteudo, "application/json")

    def pedido_local(self):
        # Só atende a própria página da calculadora. Assim, outro site aberto no
        # navegador não consegue ler nem alterar os exercícios salvos.
        porta = self.server.server_port
        permitidos = {f"127.0.0.1:{porta}", f"localhost:{porta}"}
        origem = self.headers.get("Origin")
        return self.headers.get("Host") in permitidos and (
            origem is None or urlsplit(origem).netloc in permitidos)

    def do_GET(self):
        rota = urlsplit(self.path).path
        if rota == "/api/exercicios":
            if not self.pedido_local():
                self.json(403, {"erro": "Acesso permitido só pela calculadora."})
                return
            try:
                self.json(200, listar())
            except OSError as erro:
                self.json(500, {"erro": str(erro)})
            return
        if rota not in ARQUIVOS:
            self.json(404, {"erro": "Página não encontrada."})
            return
        arquivo, tipo = ARQUIVOS[rota]
        self.responder(200, (WEB / arquivo).read_bytes(), tipo)

    def do_POST(self):
        operacao = OPERACOES.get(self.path)
        if operacao is None:
            self.json(404, {"erro": "Rota não encontrada."})
            return
        if not self.pedido_local():
            self.json(403, {"erro": "Acesso permitido só pela calculadora."})
            return
        if self.headers.get_content_type() != "application/json":
            self.json(415, {"erro": "Envie os campos como JSON."})
            return
        try:
            tamanho = int(self.headers.get("Content-Length", "0"))
            if not 0 < tamanho <= 65536:
                raise ValueError("O formulário deve ter até 64 KB.")
            dados = json.loads(self.rfile.read(tamanho).decode("utf-8"))
            self.json(200, operacao(dados))
        except (ValueError, ArithmeticError, TypeError, RecursionError) as erro:
            self.json(400, {"erro": str(erro) or "Confira os valores e o domínio da função."})
        except OSError as erro:
            self.json(500, {"erro": str(erro)})


def criar_servidor(porta=8765):
    return ThreadingHTTPServer(("127.0.0.1", porta), InterfaceHandler)


def main():
    parser = argparse.ArgumentParser(description="Interface local de métodos numéricos")
    parser.add_argument("--porta", type=int, default=8765)
    parser.add_argument("--sem-abrir", action="store_true")
    args = parser.parse_args()
    try:
        servidor = criar_servidor(args.porta)
    except OSError as erro:
        parser.exit(1, f"Não foi possível abrir a porta {args.porta}: {erro}\n"
                       "Tente python interface.py --porta 8766\n")
    url = f"http://127.0.0.1:{servidor.server_port}"
    print(f"Calculadora disponível em {url}\nCtrl+C encerra o servidor.", flush=True)
    if not args.sem_abrir:
        webbrowser.open(url)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        servidor.server_close()


if __name__ == "__main__":
    main()

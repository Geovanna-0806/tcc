import express from "express";
import dotenv from "dotenv";
import OpenAI from "openai";
import path from "path";
import fs from "fs";

dotenv.config();

const app = express();
app.use(express.json());

const groqApiKey = process.env.GROQ_KEY || process.env.GROQ_API_KEY;
const openai = new OpenAI({
  apiKey: groqApiKey,
  baseURL: "https://api.groq.com/openai/v1",
});

const USUARIOS = {
  "teste": {
    senha: "margaridas123",
    nome: "Usuário Teste"
  }
};

let proximoId = Object.keys(USUARIOS).length + 1;

const DATA_DIR = path.join(process.cwd(), "data");
const REGISTROS_FILE = path.join(DATA_DIR, "registros.json");
const CONVERSAS_FILE = path.join(DATA_DIR, "conversas.json");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function lerJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const conteudo = fs.readFileSync(file, "utf8");
    return conteudo.trim() ? JSON.parse(conteudo) : fallback;
  } catch (error) {
    console.error("Erro ao ler arquivo:", file, error.message);
    return fallback;
  }
}

function salvarJson(file, dados) {
  fs.writeFileSync(file, JSON.stringify(dados, null, 2), "utf8");
}

let loggedIn = false;
let usuarioAtual = null;

function auth(req, res, next) {
  if (loggedIn) {
    next();
  } else {
    return res.status(401).json({ success: false, message: "Faça login primeiro" });
  }
}

app.post("/api/login", (req, res) => {
  const { username, password } = req.body;

  if (USUARIOS[username] && USUARIOS[username].senha === password) {
    loggedIn = true;
    usuarioAtual = USUARIOS[username].nome;
    res.json({ success: true, message: "Login bem-sucedido", nome: usuarioAtual });
  } else {
    res.status(401).json({ success: false, message: "Usuário ou senha inválidos" });
  }
});

app.post("/api/cadastro", (req, res) => {
  const { username, password, nome } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: "Username e senha são obrigatórios" });
  }

  if (USUARIOS[username]) {
    return res.status(400).json({ success: false, message: "Username já existe" });
  }

  USUARIOS[username] = {
    senha: password,
    nome: nome || username
  };

  proximoId = Object.keys(USUARIOS).length + 1;

  loggedIn = true;
  usuarioAtual = USUARIOS[username].nome;
  res.json({ success: true, message: "Cadastro realizado com sucesso", nome: usuarioAtual });
});

app.post("/api/test-cadastro", (req, res) => {
  const { username, password } = req.body;
  console.log("Teste cadastro - username:", username, "password:", password);
  res.json({ success: true, message: "Endpoint funcionando", usuarios: USUARIOS });
});

app.listen(3002, () => {
  console.log("Teste rodando na porta 3002");
});
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import path from "path";
import fs from "fs";

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(process.cwd(), "..", "frontend")));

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

let diaryEntries = lerJson(REGISTROS_FILE, []);
let conversas = lerJson(CONVERSAS_FILE, []);
let loggedIn = false;
let usuarioAtual = null;

function auth(req, res, next) {
  if (loggedIn) {
    next();
  } else {
    return res.status(401).json({ success: false, message: "Faça login primeiro" });
  }
}

app.get("/", (req, res) => {
  res.sendFile(path.join(process.cwd(), "..", "frontend", "index.html"));
});

app.get("/diario", (req, res) => {
  res.sendFile(path.join(process.cwd(), "..", "frontend", "diario.html"));
});

app.get("/conversas", (req, res) => {
  res.sendFile(path.join(process.cwd(), "..", "frontend", "conversas.html"));
});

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

app.get("/api/auth-status", (req, res) => {
  res.json({ success: true, loggedIn, usuario: usuarioAtual });
});

app.post("/api/logout", (req, res) => {
  loggedIn = false;
  usuarioAtual = null;
  res.json({ success: true, message: "Logout realizado" });
});

app.post("/api/registro", auth, (req, res) => {
  const { content, userWantsAI, mood } = req.body;
  const entry = {
    id: diaryEntries.length + 1,
    content,
    mood: mood || "",
    userWantsAI: Boolean(userWantsAI),
    createdAt: new Date().toISOString(),
  };

  diaryEntries.push(entry);
  salvarJson(REGISTROS_FILE, diaryEntries);

  res.json({ success: true, entry });
});

app.get("/api/registro", auth, (req, res) => {
  res.json({ success: true, entries: diaryEntries });
});

app.delete("/api/registro", auth, (req, res) => {
  diaryEntries = [];
  salvarJson(REGISTROS_FILE, diaryEntries);
  res.json({ success: true });
});

app.post("/api/chat", auth, async (req, res) => {
  const { message, userWantsAI } = req.body;

  const conversa = {
    id: conversas.length + 1,
    usuario: usuarioAtual,
    mensagem: message,
    userWantsAI: Boolean(userWantsAI),
    resposta: null,
    erro: null,
    createdAt: new Date().toISOString(),
  };

  if (!userWantsAI) {
    conversa.resposta = "IA desativada. O usuário não deseja falar com a inteligência artificial.";
    conversas.push(conversa);
    salvarJson(CONVERSAS_FILE, conversas);

    return res.json({
      success: false,
      message: conversa.resposta,
    });
  }

  try {
    const response = await openai.chat.completions.create({
      model: "openai/gpt-oss-20b",
      messages: [
        {
          role: "system",
          content:
            "Voce e uma conselheira acolhedora em um chat privado, no estilo de mensagens diretas do Instagram: respostas curtas, empaticas, em portugues do Brasil, tom amigavel e sem julgamentos. Ouça o que a pessoa diz, valide sentimentos quando fizer sentido e ofereça conselhos práticos e gentis. Evite textos longos; prefira 2 a 5 frases. Se a pessoa pedir ajuda urgente de emergencia, oriente a buscar ajuda profissional ou serviços de emergencia locais.",
        },
        { role: "user", content: message },
      ],
      temperature: 0.7,
    });

    const aiMessage = response.choices[0].message.content;

    conversa.resposta = aiMessage;
    conversas.push(conversa);
    salvarJson(CONVERSAS_FILE, conversas);

    res.json({ success: true, message: aiMessage });
  } catch (error) {
    console.error("Erro da OpenAI:", error.message);

    conversa.erro = error.message;
    conversa.resposta = "Erro ao processar mensagem com IA";
    conversas.push(conversa);
    salvarJson(CONVERSAS_FILE, conversas);

    res.status(500).json({
      success: false,
      message: conversa.resposta,
    });
  }
});

app.get("/api/conversas", auth, (req, res) => {
  res.json({ success: true, conversas });
});

app.delete("/api/conversas", auth, (req, res) => {
  conversas = [];
  salvarJson(CONVERSAS_FILE, conversas);
  res.json({ success: true });
});

app.listen(port, () => {
  console.log(`Servidor do Diário de uma memória rodando em http://localhost:${port}`);
  console.log(`Acesse: http://localhost:3001`);
  console.log(`Faça login com: usuário=teste, senha=margaridas123`);
});

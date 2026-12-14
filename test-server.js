const fetch = require('node-fetch');

async function test() {
  try {
    const res = await fetch('http://localhost:3001/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'teste', password: 'margaridas123' })
    });
    const data = await res.json();
    console.log('Login result:', data);
  } catch (err) {
    console.error('Error:', err.message);
  }
}

test();
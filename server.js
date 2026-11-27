const express = require('express');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 8080;

// Salud: responde que la app está viva
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Información de la app y del contenedor que responde
app.get('/info', (_req, res) => {
  res.status(200).json({
    app: 'devops-eval',
    version: '1.0.0',
    hostname: os.hostname()
  });
});

// Confirma que el secreto se cargó, sin mostrar su valor
app.get('/secret-check', (_req, res) => {
  const secret = process.env.API_KEY;
  if (!secret) {
    return res.status(500).json({ secret_loaded: false });
  }
  return res.status(200).json({ secret_loaded: true, length: secret.length });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on port ${PORT}`);
});

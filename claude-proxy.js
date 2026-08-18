// Función serverless de Netlify.
// Se ejecuta en el servidor (nunca en el navegador del usuario), por eso
// aquí SÍ es seguro usar la API key: nunca queda expuesta en el código fuente
// que descarga el visitante de la página.
//
// El HTML llama a esta función en /.netlify/functions/claude-proxy en vez de
// llamar directamente a https://api.anthropic.com/v1/messages.

exports.handler = async function (event) {
  // Solo aceptamos POST
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Método no permitido, usa POST.' })
    };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: 'Falta configurar la variable de entorno ANTHROPIC_API_KEY en Netlify (Site settings > Environment variables).'
      })
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body);
  } catch (e) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Cuerpo de la solicitud inválido (no es JSON).' })
    };
  }

  // Por seguridad, forzamos el modelo y el límite de tokens desde aquí
  // en vez de confiar en lo que mande el navegador.
  const body = {
    model: 'claude-sonnet-4-6',
    max_tokens: payload.max_tokens || 1000,
    messages: payload.messages
  };

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(body)
    });

    const data = await response.json();

    return {
      statusCode: response.status,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Error al contactar la API de Anthropic: ' + err.message })
    };
  }
};

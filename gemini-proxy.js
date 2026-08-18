// Función serverless de Netlify.
// Usa la API de Gemini (Google) en vez de la API de Anthropic, porque Gemini
// ofrece un nivel gratuito real (gemini-2.5-flash / gemini-2.5-flash-lite)
// sin necesidad de tarjeta de crédito. Ideal para no gastar en tokens con
// un volumen bajo/medio de PDFs analizados.
//
// Traduce el formato de mensajes "estilo Anthropic" que ya arma el HTML
// (bloques {type:'image'|'text', ...}) al formato que espera Gemini, y
// devuelve la respuesta ya traducida de vuelta al formato que el HTML sabe
// leer ({ content: [{ type: 'text', text: '...' }] }), para no tener que
// tocar el resto del código del front-end.
//
// Modelo: puedes cambiar GEMINI_MODEL a 'gemini-2.5-flash-lite' si quieres
// aún más cuota gratis diaria (a cambio de un poco menos de precisión).
const GEMINI_MODEL = 'gemini-2.5-flash';

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Método no permitido, usa POST.' })
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: 'Falta configurar la variable de entorno GEMINI_API_KEY en Netlify (Site settings > Environment variables). Consigue una gratis en https://aistudio.google.com/apikey'
      })
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body);
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Cuerpo de la solicitud inválido (no es JSON).' }) };
  }

  const mensaje = payload.messages && payload.messages[0];
  const bloques = (mensaje && mensaje.content) || [];

  // Traduce bloques estilo Anthropic -> "parts" de Gemini
  const parts = bloques.map(bloque => {
    if (bloque.type === 'image') {
      return {
        inline_data: {
          mime_type: bloque.source.media_type,
          data: bloque.source.data
        }
      };
    }
    return { text: bloque.text || '' };
  });

  const geminiBody = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      maxOutputTokens: payload.max_tokens || 1500,
      temperature: 0.1
    }
  };

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiBody)
    });

    const data = await response.json();

    if (!response.ok || data.error) {
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: (data.error && data.error.message) || 'Error desconocido de la API de Gemini.' })
      };
    }

    const candidato = data.candidates && data.candidates[0];
    const textoCompleto = candidato && candidato.content && candidato.content.parts
      ? candidato.content.parts.map(p => p.text || '').join('\n')
      : '';

    // Se devuelve en el mismo formato que ya sabe leer el HTML (estilo Anthropic)
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: [{ type: 'text', text: textoCompleto }] })
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Error al contactar la API de Gemini: ' + err.message }) };
  }
};

import { handleApiRequest } from './_lib/handlers.js';

export default async function handler(req, res) {
  try {
    await handleApiRequest(req, res);
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          success: false,
          message: err?.message || 'Internal Server Error',
        })
      );
    }
  }
}

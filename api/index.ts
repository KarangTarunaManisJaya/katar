import type { ServerResponse } from 'http';
import { handleApiRequest, type ApiRequest } from './_lib/handlers';

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  await handleApiRequest(req, res);
}

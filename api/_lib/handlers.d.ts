import type { IncomingMessage, ServerResponse } from 'http';

export interface ApiRequest extends IncomingMessage {
  body?: any;
  query?: Record<string, string | string[] | undefined>;
}

export declare function handleApiRequest(req: ApiRequest, res: ServerResponse): Promise<boolean>;

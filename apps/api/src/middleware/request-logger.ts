import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pinoHttp } from 'pino-http';
import { logger } from '../config/logger.js';
import { serializeError } from '../utils/serialize-error.js';

export const requestLogger = pinoHttp({
  logger,
  genReqId: (_request, response) => {
    const requestId = randomUUID();
    response.setHeader('x-request-id', requestId);
    return requestId;
  },
  serializers: {
    req: (request: IncomingMessage) => ({
      id: request.id === undefined ? undefined : String(request.id),
      method: request.method,
      path: (request.url ?? '').split('?')[0] ?? '',
    }),
    res: (response: ServerResponse) => ({
      statusCode: response.statusCode,
    }),
    err: serializeError,
  },
});

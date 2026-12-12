import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('API foundation', () => {
  const app = createApp();

  describe('GET /api/health', () => {
    it('returns a successful health response', async () => {
      const response = await request(app).get('/api/health').expect(200);

      expect(response.body).to.have.property('status', 'ok');
      expect(response.body).to.have.property('timestamp').that.is.a('string');
      expect(response.body).to.have.property('uptimeSeconds').that.is.a('number');
      expect(response.headers['x-request-id']).to.be.a('string').and.not.empty;
    });
  });

  describe('error handling', () => {
    it('returns a consistent error response for unknown routes', async () => {
      const response = await request(app).get('/api/unknown').expect(404);

      expect(response.body).to.deep.equal({
        error: {
          code: 'NOT_FOUND',
          message: 'The requested resource was not found.',
          details: [],
        },
      });
    });

    it('returns a safe error response for malformed JSON', async () => {
      const response = await request(app)
        .post('/api/health')
        .set('Content-Type', 'application/json')
        .send('{ invalid json')
        .expect(400);

      expect(response.body).to.deep.equal({
        error: {
          code: 'INVALID_JSON',
          message: 'The request body contains invalid JSON.',
          details: [],
        },
      });
    });
  });
});

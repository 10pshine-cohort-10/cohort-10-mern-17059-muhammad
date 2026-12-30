import { expect } from 'chai';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { testOrigin } from './auth.test-helpers.js';

describe('API foundation', () => {
  const app = createApp();

  describe('CORS preflight', () => {
    it('allows PUT requests from the configured frontend origin', async () => {
      const response = await request(app)
        .options('/api/v1/notes/note-1/tags')
        .set('Origin', testOrigin)
        .set('Access-Control-Request-Method', 'PUT')
        .set('Access-Control-Request-Headers', 'authorization,content-type')
        .expect(204);

      expect(response.headers['access-control-allow-origin']).to.equal(testOrigin);
      expect(response.headers['access-control-allow-credentials']).to.equal('true');
      expect(response.headers['access-control-allow-methods'])
        .to.be.a('string')
        .and.include('PUT');
    });

    it('rejects preflight requests from other origins', async () => {
      const response = await request(app)
        .options('/api/v1/notes/note-1/tags')
        .set('Origin', 'https://attacker.example')
        .set('Access-Control-Request-Method', 'PUT')
        .expect(403);

      expect(response.body.error.code).to.equal('FORBIDDEN');
      expect(response.headers['access-control-allow-origin']).to.be.undefined;
    });
  });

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

    it('returns a safe error response for an unsupported request charset', async () => {
      const response = await request(app)
        .post('/api/health')
        .set('Content-Type', 'application/json; charset=iso-8859-1')
        .send('{}')
        .expect(415);

      expect(response.body).to.deep.equal({
        error: {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'The request body encoding is not supported.',
          details: [],
        },
      });
    });

    it('returns a safe error response when the JSON body exceeds 1 MB', async () => {
      const response = await request(app)
        .post('/api/health')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ data: 'a'.repeat(1024 * 1024) }))
        .expect(413);

      expect(response.body).to.deep.equal({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'The request body is too large.',
          details: [],
        },
      });
    });
  });
});

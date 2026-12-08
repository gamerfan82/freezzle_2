import { Test, TestingModule } from '@nestjs/testing';
import { RequestMethod, type INestApplication } from '@nestjs/common';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';

type QueryRawMock = jest.Mock<Promise<unknown>, unknown[]>;

function buildPrismaStub(queryRaw: QueryRawMock): { checkHealth: () => Promise<unknown> } {
  return {
    checkHealth: async () => {
      const startedAt = Date.now();
      try {
        await queryRaw();
        return { status: 'up', latencyMs: Date.now() - startedAt };
      } catch (error) {
        return {
          status: 'down',
          latencyMs: Date.now() - startedAt,
          error: error instanceof Error ? error.message : 'unknown',
        };
      }
    },
  };
}

async function createApp(prismaStub: object): Promise<INestApplication> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(PrismaService)
    .useValue(prismaStub)
    .compile();

  const app = moduleFixture.createNestApplication();
  const config = app.get(AppConfigService);

  app.setGlobalPrefix(config.apiPrefix, {
    exclude: [{ path: 'health', method: RequestMethod.GET }],
  });
  app.useGlobalFilters(new AllExceptionsFilter());

  await app.init();
  return app;
}

describe('Health (e2e)', () => {
  let app: INestApplication;

  afterEach(async () => {
    if (app) await app.close();
  });

  it('GET /health returns 200 with app metadata when the database is reachable', async () => {
    app = await createApp(buildPrismaStub(jest.fn().mockResolvedValue([{ '?column?': 1 }])));

    const response = await request(app.getHttpServer()).get('/health').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      environment: 'test',
      database: { status: 'up' },
    });
    expect(typeof response.body.timestamp).toBe('string');
    expect(typeof response.body.version).toBe('string');
    expect(response.body.uptimeSeconds).toBeGreaterThanOrEqual(0);
    // No credentials or connection strings may leak.
    expect(JSON.stringify(response.body)).not.toContain('postgresql://');
    expect(JSON.stringify(response.body)).not.toContain('password');
  });

  it('GET /health returns 503 when the database probe fails', async () => {
    app = await createApp(
      buildPrismaStub(
        jest.fn().mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:5432')),
      ),
    );

    const response = await request(app.getHttpServer()).get('/health').expect(503);

    expect(response.body.status).toBe('error');
    expect(response.body.database.status).toBe('down');
  });

  it('serves health outside the global API prefix', async () => {
    app = await createApp(buildPrismaStub(jest.fn().mockResolvedValue([{ '?column?': 1 }])));

    await request(app.getHttpServer()).get('/api/v1/health').expect(404);
  });
});

import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  it('reports database up when the probe query succeeds', async () => {
    const service = new PrismaService();
    const querySpy = jest.spyOn(service, '$queryRaw').mockResolvedValue([{ '?column?': 1 }]);

    const result = await service.checkHealth();

    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('up');
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(result.error).toBeUndefined();
  });

  it('reports database down instead of throwing when the probe fails', async () => {
    const service = new PrismaService();
    jest.spyOn(service, '$queryRaw').mockRejectedValue(new Error('connection refused'));

    const result = await service.checkHealth();

    expect(result.status).toBe('down');
    expect(result.error).toBe('connection refused');
  });
});

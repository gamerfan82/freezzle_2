import { RequestMethod, ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AppConfigService } from '../src/config/app-config.service';
import { PrismaService } from '../src/database/prisma.service';
import { MarketplaceFixtures, type TaxonomySet } from './marketplace.fixtures';

/**
 * ADMIN taxonomy management (P4-04.3).
 *
 * The identity stack is real: a registered account is promoted to `ADMIN` in
 * the test database. Authorization tests also prove a token cannot carry a
 * role and that sellers can still edit their own listings after a referenced
 * taxonomy row is deactivated.
 */

describe('Admin taxonomy API (e2e)', () => {
  const PASSWORD = 'Str0ng-Passw0rd!';
  const RUN_ID = randomUUID().slice(0, 8);

  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let fixtures: MarketplaceFixtures;
  let admin: { id: string; token: string };
  let user: { id: string; token: string };
  let taxonomy: TaxonomySet;

  jest.setTimeout(90_000);

  interface Account {
    id: string;
    token: string;
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    const config = app.get(AppConfigService);

    const databaseName = decodeURIComponent(
      new URL(config.databaseUrl).pathname.replace(/^\//, ''),
    );
    if (!databaseName.endsWith('_test')) {
      throw new Error('Admin taxonomy e2e must run against a *_test database');
    }

    base = `/${config.apiPrefix}`;
    app.setGlobalPrefix(config.apiPrefix, {
      exclude: [{ path: 'health', method: RequestMethod.GET }],
    });
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        forbidUnknownValues: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());

    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  async function register(label: string): Promise<Account> {
    const email = `admin-tax-${RUN_ID}-${label}-${randomUUID().slice(0, 6)}@example.test`;
    const response = await request(app.getHttpServer())
      .post(`${base}/auth/register`)
      .send({ email, password: PASSWORD })
      .expect(201);

    const account = {
      id: response.body.user.id as string,
      token: response.body.accessToken as string,
    };
    fixtures.userIds.push(account.id);
    return account;
  }

  const auth = (account?: Account) => (account ? { Authorization: `Bearer ${account.token}` } : {});

  const post = (path: string, body: object, account?: Account) =>
    request(app.getHttpServer())
      .post(`${base}/admin/taxonomy${path}`)
      .set(auth(account))
      .send(body);

  const patch = (path: string, body: object, account?: Account) =>
    request(app.getHttpServer())
      .patch(`${base}/admin/taxonomy${path}`)
      .set(auth(account))
      .send(body);

  const sellerPost = (path: string, body: object, account: Account) =>
    request(app.getHttpServer())
      .post(`${base}/seller/listings${path}`)
      .set(auth(account))
      .send(body);

  beforeEach(async () => {
    fixtures = new MarketplaceFixtures(prisma);
    taxonomy = await fixtures.taxonomy();
    admin = await register('admin');
    user = await register('user');
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
  });

  afterEach(async () => {
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'USER' } });
    await fixtures.cleanup();
  });

  const slug = (prefix: string) => `${prefix}-${RUN_ID}-${randomUUID().slice(0, 6)}`;

  describe('authorization', () => {
    it('rejects anonymous and regular-user writes', async () => {
      const body = { slug: slug('cat'), name: 'دسته' };
      await post('/categories', body).expect(401);
      const forbidden = await post('/categories', body, user).expect(403);
      expect(forbidden.body.code).toBe('FORBIDDEN');
      await patch(`/categories/${taxonomy.category.id}`, { name: 'x' }, user).expect(403);
    });

    it('rejects an administrator identity in the body instead of trusting it', async () => {
      const body = { slug: slug('cat'), name: 'دسته', createdById: admin.id, role: 'ADMIN' };

      await post('/categories', body, user).expect(403);
      await post('/categories', body, admin).expect(400);
    });
  });

  describe('create and update', () => {
    it('creates a category and translates a duplicate slug', async () => {
      const categorySlug = slug('cat');
      const created = await post(
        '/categories',
        { slug: categorySlug, name: 'سواری', sortOrder: 2 },
        admin,
      ).expect(201);
      fixtures.categoryIds.push(created.body.id as string);
      expect(created.body).toMatchObject({
        slug: categorySlug,
        name: 'سواری',
        sortOrder: 2,
        isActive: true,
      });

      const duplicate = await post(
        '/categories',
        { slug: categorySlug, name: 'Other' },
        admin,
      ).expect(409);
      expect(duplicate.body.code).toBe('CATEGORY_SLUG_TAKEN');

      const renamed = await patch(
        `/categories/${created.body.id}`,
        { name: 'سواری و شهری' },
        admin,
      ).expect(200);
      expect(renamed.body.name).toBe('سواری و شهری');
    });

    it('validates parents and per-parent slugs for types and models', async () => {
      const missingParent = await post(
        '/types',
        { categoryId: '00000000-0000-4000-8000-000000000000', slug: slug('t'), name: 'x' },
        admin,
      ).expect(400);
      expect(missingParent.body.code).toBe('CATEGORY_NOT_FOUND');

      const category = await post('/categories', { slug: slug('cat'), name: 'دسته' }, admin).expect(
        201,
      );
      fixtures.categoryIds.push(category.body.id as string);

      const typeSlug = slug('type');
      const type = await post(
        '/types',
        { categoryId: category.body.id, slug: typeSlug, name: 'نوع' },
        admin,
      ).expect(201);
      fixtures.typeIds.push(type.body.id as string);

      const duplicate = await post(
        '/types',
        { categoryId: category.body.id, slug: typeSlug, name: 'Other' },
        admin,
      ).expect(409);
      expect(duplicate.body.code).toBe('TYPE_SLUG_TAKEN');

      const make = await post('/makes', { slug: slug('make'), name: 'سازنده' }, admin).expect(201);
      fixtures.makeIds.push(make.body.id as string);

      const model = await post(
        '/models',
        { makeId: make.body.id, categoryId: category.body.id, slug: slug('model'), name: 'مدل' },
        admin,
      ).expect(201);
      fixtures.modelIds.push(model.body.id as string);
      expect(model.body).toMatchObject({ makeId: make.body.id, categoryId: category.body.id });
    });

    it('creates body types and attributes with options, rejecting duplicate keys', async () => {
      const bodyType = await post(
        '/body-types',
        { slug: slug('body'), name: 'شاسی‌بلند', categoryId: null },
        admin,
      ).expect(201);
      fixtures.bodyTypeIds.push(bodyType.body.id as string);
      expect(bodyType.body.categoryId).toBeNull();

      const key = `color_${RUN_ID}`;
      const attribute = await post(
        '/attributes',
        {
          key,
          label: 'رنگ',
          dataType: 'ENUM',
          options: [
            { value: 'white', label: 'سفید' },
            { value: 'black', label: 'مشکی' },
          ],
        },
        admin,
      ).expect(201);
      const attributeId = attribute.body.id as string;
      fixtures.definitionIds.push(attributeId);
      expect(attribute.body.options).toHaveLength(2);

      const duplicateKey = await post(
        '/attributes',
        { key, label: 'Other', dataType: 'STRING' },
        admin,
      ).expect(409);
      expect(duplicateKey.body.code).toBe('ATTRIBUTE_KEY_TAKEN');

      const nonEnum = await post(
        '/attributes',
        {
          key: `${key}_number`,
          label: 'Number',
          dataType: 'NUMBER',
          options: [{ value: 'a', label: 'a' }],
        },
        admin,
      ).expect(400);
      expect(nonEnum.body.code).toBe('ATTRIBUTE_TYPE_MISMATCH');

      const duplicateOptions = await post(
        '/attributes',
        {
          key: `${key}_duplicate`,
          label: 'Duplicate options',
          dataType: 'ENUM',
          options: [
            { value: 'same', label: 'One' },
            { value: 'same', label: 'Two' },
          ],
        },
        admin,
      ).expect(409);
      expect(duplicateOptions.body).toMatchObject({
        code: 'ATTRIBUTE_OPTION_TAKEN',
        field: 'value',
      });

      const option = await post(
        `/attributes/${attributeId}/options`,
        { value: 'blue', label: 'آبی' },
        admin,
      ).expect(201);

      const duplicateOption = await post(
        `/attributes/${attributeId}/options`,
        { value: 'blue', label: 'Other' },
        admin,
      ).expect(409);
      expect(duplicateOption.body.code).toBe('ATTRIBUTE_OPTION_TAKEN');

      const relabeled = await patch(
        `/attributes/${attributeId}/options/${option.body.id}`,
        { label: 'آبی روشن' },
        admin,
      ).expect(200);
      expect(relabeled.body.label).toBe('آبی روشن');
    });

    it('enforces the option parent named by the nested route', async () => {
      const parent = await post(
        '/attributes',
        {
          key: `parent_a_${RUN_ID}`,
          label: 'Parent A',
          dataType: 'ENUM',
          options: [{ value: 'one', label: 'One' }],
        },
        admin,
      ).expect(201);
      const other = await post(
        '/attributes',
        {
          key: `parent_b_${RUN_ID}`,
          label: 'Parent B',
          dataType: 'ENUM',
          options: [{ value: 'two', label: 'Two' }],
        },
        admin,
      ).expect(201);
      fixtures.definitionIds.push(parent.body.id as string, other.body.id as string);
      const otherOption = other.body.options[0] as { id: string; label: string };

      const mismatched = await patch(
        `/attributes/${parent.body.id}/options/${otherOption.id}`,
        { label: 'Changed' },
        admin,
      ).expect(404);
      expect(mismatched.body.code).toBe('TAXONOMY_NOT_FOUND');

      const unknown = await patch(
        `/attributes/${parent.body.id}/options/00000000-0000-4000-8000-000000000000`,
        { label: 'Changed' },
        admin,
      ).expect(404);
      expect(unknown.body.code).toBe('TAXONOMY_NOT_FOUND');

      const unchanged = await prisma.vehicleAttributeOption.findUniqueOrThrow({
        where: { id: otherOption.id },
        select: { label: true, attributeId: true },
      });
      expect(unchanged).toEqual({ label: 'Two', attributeId: other.body.id });

      const updated = await patch(
        `/attributes/${other.body.id}/options/${otherOption.id}`,
        { label: 'Two updated' },
        admin,
      ).expect(200);
      expect(updated.body.label).toBe('Two updated');
    });

    it('rejects an unknown query/body field and an invalid slug', async () => {
      await post('/makes', { slug: 'Not Valid', name: 'x' }, admin).expect(400);
      await post('/makes', { slug: slug('make'), name: 'x', isFeatured: true }, admin).expect(400);
      await patch('/makes/00000000-0000-4000-8000-000000000000', { name: 'x' }, admin).expect(404);

      const empty = await patch(`/makes/${taxonomy.make.id}`, {}, admin).expect(400);
      expect(empty.body.code).toBe('EMPTY_UPDATE');
    });
  });

  describe('freeze rules and deactivation', () => {
    async function sellerDraft(account: Account, overrides: Record<string, unknown> = {}) {
      const response = await sellerPost(
        '',
        {
          slug: `admin-tax-draft-${randomUUID()}`,
          title: 'پژو 206',
          description: 'توضیحات',
          condition: 'USED',
          categoryId: taxonomy.category.id,
          typeId: taxonomy.type.id,
          makeId: taxonomy.make.id,
          modelId: taxonomy.model.id,
          bodyTypeId: taxonomy.bodyType.id,
          year: 1402,
          price: { amount: '12500000', currency: 'TOMAN' },
          attributes: { [taxonomy.attributeKey]: 'yes' },
          ...overrides,
        },
        account,
      ).expect(201);

      fixtures.listingIds.push(response.body.id as string);
      return response.body as { id: string };
    }

    it('protects referenced slugs, keys and option values', async () => {
      await sellerDraft(user);

      const frozenType = await patch(
        `/types/${taxonomy.type.id}`,
        { slug: `${taxonomy.type.slug}-new` },
        admin,
      ).expect(400);
      expect(frozenType.body.code).toBe('TAXONOMY_PARENT_IMMUTABLE');

      const frozenCategory = await patch(
        `/categories/${taxonomy.category.id}`,
        { slug: `${taxonomy.category.slug}-new` },
        admin,
      ).expect(400);
      expect(frozenCategory.body.code).toBe('TAXONOMY_PARENT_IMMUTABLE');

      const option = await prisma.vehicleAttributeOption.findFirstOrThrow({
        where: { attributeId: taxonomy.attributeId, value: 'yes' },
        select: { id: true },
      });
      const frozenOption = await patch(
        `/attributes/${taxonomy.attributeId}/options/${option.id}`,
        { value: 'yep' },
        admin,
      ).expect(400);
      expect(frozenOption.body.code).toBe('TAXONOMY_PARENT_IMMUTABLE');
    });

    it('deactivation hides the type from the public picker but keeps the listing editable', async () => {
      const draft = await sellerDraft(user);

      await patch(`/types/${taxonomy.type.id}`, { isActive: false }, admin).expect(200);

      const publicTypes = await request(app.getHttpServer())
        .get(`${base}/taxonomy/types?categoryId=${taxonomy.category.id}`)
        .expect(200);
      expect(publicTypes.body.items.map((item: { id: string }) => item.id)).not.toContain(
        taxonomy.type.id,
      );

      const updated = await request(app.getHttpServer())
        .patch(`${base}/seller/listings/${draft.id}/commercial`)
        .set(auth(user))
        .send({ price: { amount: '11000000', currency: 'TOMAN' } })
        .expect(200);
      expect(updated.body.price.amount).toBe('11000000');

      await request(app.getHttpServer()).get(`${base}/listings`).expect(200);
    });
  });

  describe('admin reads', () => {
    it('rejects anonymous and regular-user reads', async () => {
      await request(app.getHttpServer()).get(`${base}/admin/taxonomy/categories`).expect(401);

      const forbidden = await request(app.getHttpServer())
        .get(`${base}/admin/taxonomy/categories`)
        .set(auth(user))
        .expect(403);
      expect(forbidden.body.code).toBe('FORBIDDEN');
    });

    it('lists retired rows with their flags and filters by parent', async () => {
      await patch(`/categories/${taxonomy.category.id}`, { isActive: false }, admin).expect(200);
      await patch(`/body-types/${taxonomy.bodyType.id}`, { isActive: false }, admin).expect(200);
      await patch(`/makes/${taxonomy.make.id}`, { isActive: false }, admin).expect(200);
      await patch(`/attributes/${taxonomy.attributeId}`, { isActive: false }, admin).expect(200);

      const categories = await request(app.getHttpServer())
        .get(`${base}/admin/taxonomy/categories`)
        .set(auth(admin))
        .expect(200);
      expect(categories.body.items).toContainEqual(
        expect.objectContaining({ id: taxonomy.category.id, isActive: false }),
      );

      // The public picker still hides the retired parent.
      const publicCategories = await request(app.getHttpServer())
        .get(`${base}/taxonomy/categories`)
        .expect(200);
      expect(publicCategories.body.items.map((item: { id: string }) => item.id)).not.toContain(
        taxonomy.category.id,
      );

      const types = await request(app.getHttpServer())
        .get(`${base}/admin/taxonomy/types?categoryId=${taxonomy.category.id}`)
        .set(auth(admin))
        .expect(200);
      expect(types.body.items).toContainEqual(
        expect.objectContaining({
          id: taxonomy.type.id,
          categoryId: taxonomy.category.id,
          isActive: true,
        }),
      );

      const makes = await request(app.getHttpServer())
        .get(`${base}/admin/taxonomy/makes`)
        .set(auth(admin))
        .expect(200);
      expect(makes.body.items).toContainEqual(
        expect.objectContaining({ id: taxonomy.make.id, isActive: false }),
      );

      const models = await request(app.getHttpServer())
        .get(`${base}/admin/taxonomy/models?makeId=${taxonomy.make.id}`)
        .set(auth(admin))
        .expect(200);
      expect(models.body.items).toContainEqual(
        expect.objectContaining({ id: taxonomy.model.id, makeId: taxonomy.make.id }),
      );

      const bodyTypes = await request(app.getHttpServer())
        .get(`${base}/admin/taxonomy/body-types`)
        .set(auth(admin))
        .expect(200);
      expect(bodyTypes.body.items).toContainEqual(
        expect.objectContaining({ id: taxonomy.bodyType.id, isActive: false }),
      );

      const attributes = await request(app.getHttpServer())
        .get(`${base}/admin/taxonomy/attributes?categoryId=${taxonomy.category.id}`)
        .set(auth(admin))
        .expect(200);
      const attribute = attributes.body.items.find(
        (item: { id: string }) => item.id === taxonomy.attributeId,
      );
      expect(attribute).toMatchObject({ isActive: false, dataType: 'ENUM' });
      expect(attribute.options.map((option: { value: string }) => option.value).sort()).toEqual([
        'no',
        'yes',
      ]);

      await request(app.getHttpServer())
        .get(`${base}/admin/taxonomy/types?categoryId=not-a-uuid`)
        .set(auth(admin))
        .expect(400);
    });
  });
});

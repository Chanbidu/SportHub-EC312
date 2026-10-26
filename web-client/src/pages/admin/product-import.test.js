import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeProductImportPreview, normalizeProductImportResult, productImportFileError, productImportImageUrl } from './product-import.js';

const preview = () => ({ preview_token: 'a'.repeat(64), expires_at: '2026-10-26T12:00:00+07:00', can_import: true,
  rows: [{ row_number: 2, sku: 'TEST-01', errors: [], image_count: 1, image_previews: ['https://example.com/photo.jpg'] }],
  errors: [], warnings: [], summary: { total: 1, valid: 1, invalid: 0, images: 1 } });
const result = () => ({ created_count: '2', product_ids: ['12', '13'], variant_ids: ['21', '22'],
  created: [{ product_id: 12, variant_id: 21, sku: 'TEST-01' }, { product_id: 13, variant_id: 22, sku: 'TEST-02' }] });

test('row errors or unresolved server totals never enable bulk import', () => {
  assert.equal(normalizeProductImportPreview(preview()).can_import, true);
  const invalid = preview(); invalid.rows[0].errors.push({ message: 'SKU already exists' });
  invalid.summary.valid = 0; invalid.summary.invalid = 1;
  assert.equal(normalizeProductImportPreview(invalid).can_import, false);
  assert.equal(normalizeProductImportPreview({ ...preview(), errors: [{ message: 'Bad header' }] }).can_import, false);
  assert.equal(normalizeProductImportPreview({ ...preview(), preview_token: '' }).can_import, false);
  assert.equal(normalizeProductImportPreview({ ...preview(), can_import: 'true' }).can_import, false);
  assert.equal(normalizeProductImportPreview({ ...preview(), summary: { total: 2, valid: 1, invalid: 0, images: 1 } }), null);
});

test('a commit response must confirm the actual number of distinct created product IDs', () => {
  assert.deepEqual(normalizeProductImportResult(result()).product_ids, [12, 13]);
  for (const data of [{ created_count: 0, product_ids: [] }, { created_count: 2, product_ids: [12] }, { created_count: 2, product_ids: [12, 12] }, { created_count: true, product_ids: [12] }]) {
    assert.equal(normalizeProductImportResult(data), null);
  }
});

test('preview image totals and row validity must reconcile with the rows', () => {
  for (const change of [
    data => { data.summary.images = 0; },
    data => { data.rows[0].image_count = 2; },
    data => { data.rows[0].image_previews = [null]; },
    data => { data.summary.valid = 0; data.summary.invalid = 1; },
  ]) {
    const data = preview(); change(data);
    assert.equal(normalizeProductImportPreview(data), null);
  }
});

test('a commit response must match the expected batch and its variant identities', () => {
  assert.equal(normalizeProductImportResult(result(), 2).created_count, 2);
  assert.equal(normalizeProductImportResult(result(), 1), null);
  for (const change of [
    data => { data.variant_ids = [21, 21]; },
    data => { data.created[0].product_id = 99; },
    data => { data.created[1].variant_id = 23; },
    data => { data.created[0].sku = ''; },
    data => { delete data.created; },
  ]) {
    const data = result(); change(data);
    assert.equal(normalizeProductImportResult(data), null);
  }
});

test('only supported nonempty files within the server limit can be previewed', () => {
  assert.equal(productImportFileError({ name: 'products.xlsx', size: 1000 }), '');
  assert.equal(productImportFileError({ name: 'products.CSV', size: 1000 }), '');
  assert.equal(productImportFileError({ name: 'products.xls', size: 1000 }), 'file_type');
  assert.equal(productImportFileError({ name: 'products.csv', size: 0 }), 'empty_file');
  assert.equal(productImportFileError({ name: 'products.xlsx', size: 1572865 }), 'file_size');
});

test('image previews reject executable, credential-bearing and escaping URLs', () => {
  assert.equal(productImportImageUrl('https://example.com/product.jpg'), 'https://example.com/product.jpg');
  assert.equal(productImportImageUrl('/uploads/products/image.jpg'), '/uploads/products/image.jpg');
  for (const value of ['javascript:alert(1)', 'data:image/svg+xml,test', 'https://user:password@example.com/image', '/uploads/../private/image.jpg', '/uploads/%2e%2e%2fprivate/image.jpg', '/uploads/a%5cb.jpg', '//example.com/image', '/private/image.jpg', 'https://example.com/a\nb.jpg', 'https://example.com/a b.jpg', 'https:\\example.com/image.jpg']) {
    assert.equal(productImportImageUrl(value), '');
  }
});

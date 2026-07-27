import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import { expect, test } from '@playwright/test';

import type { CheckoutInformation } from '../src/models/CheckoutInformation';
import type { OrderData } from '../src/models/OrderData';
import type { Product } from '../src/models/Product';
import { CartPage } from '../src/pages/CartPage';
import { CheckoutCompletePage } from '../src/pages/CheckoutCompletePage';
import { CheckoutInformationPage } from '../src/pages/CheckoutInformationPage';
import { CheckoutOverviewPage } from '../src/pages/CheckoutOverviewPage';
import { InventoryPage } from '../src/pages/InventoryPage';
import { LoginPage } from '../src/pages/LoginPage';
import { XlsxService } from '../src/services/XlsxService';

const USERNAME = 'standard_user';
const PASSWORD = 'secret_sauce';

const PRODUCT_NAMES = [
  'Sauce Labs Backpack',
  'Sauce Labs Bike Light',
  'Sauce Labs Bolt T-Shirt',
] as const;

const CHECKOUT_INFORMATION: CheckoutInformation = {
  firstName: 'Ilya',
  lastName: 'Shutov',
  postalCode: '190000',
};

const OUTPUT_DIRECTORY = resolve(process.cwd(), 'output');
const PDF_OUTPUT_PATH = resolve(OUTPUT_DIRECTORY, 'order.pdf');
const XLSX_OUTPUT_PATH = resolve(OUTPUT_DIRECTORY, 'order-report.xlsx');

interface ComparableProduct {
  name: string;
  description: string;
  price: number;
}

function isSameProduct(first: Product, second: Product): boolean {
  if (first.id !== undefined && second.id !== undefined) {
    return first.id === second.id;
  }

  return first.name === second.name;
}

function normalizeProducts(products: readonly Product[]): ComparableProduct[] {
  return products
    .map(({ name, description, price }) => ({ name, description, price }))
    .sort((first, second) => {
      const byName = first.name.localeCompare(second.name);

      if (byName !== 0) {
        return byName;
      }

      const byDescription = first.description.localeCompare(second.description);

      return byDescription !== 0 ? byDescription : first.price - second.price;
    });
}

function toMoneyCents(value: number): number {
  return Math.round(value * 100);
}

async function cleanOutputDirectory(): Promise<void> {
  await mkdir(OUTPUT_DIRECTORY, { recursive: true });

  const entries = await readdir(OUTPUT_DIRECTORY, { withFileTypes: true });

  await Promise.all(
    entries
      .filter(({ name }) => name !== '.gitkeep')
      .map((entry) =>
        rm(resolve(OUTPUT_DIRECTORY, entry.name), {
          recursive: entry.isDirectory(),
          force: true,
        }),
      ),
  );
}

async function expectNonEmptyFile(filePath: string): Promise<void> {
  const fileStat = await stat(filePath);

  expect(fileStat.isFile()).toBe(true);
  expect(fileStat.size).toBeGreaterThan(0);
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

test('оформление заказа и сохранение отчёта', async ({ page }, testInfo) => {
  const loginPage = new LoginPage(page);
  const inventoryPage = new InventoryPage(page);
  const cartPage = new CartPage(page);
  const checkoutInformationPage = new CheckoutInformationPage(page);
  const checkoutOverviewPage = new CheckoutOverviewPage(page);
  const checkoutCompletePage = new CheckoutCompletePage(page);
  const xlsxService = new XlsxService();

  await cleanOutputDirectory();

  await loginPage.open();
  await loginPage.login(USERNAME, PASSWORD);

  await expect(page).toHaveURL(/\/inventory\.html$/);

  const addedProducts = await inventoryPage.addProductsByNames(PRODUCT_NAMES);

  expect(addedProducts).toHaveLength(PRODUCT_NAMES.length);
  expect(addedProducts.map(({ name }) => name)).toEqual([...PRODUCT_NAMES]);

  for (const product of addedProducts) {
    expect(product.name.trim()).not.toBe('');
    expect(product.description.trim()).not.toBe('');
    expect(Number.isFinite(product.price)).toBe(true);
    expect(product.price).toBeGreaterThan(0);

    if (product.id !== undefined) {
      expect(product.id).toMatch(/^\d+$/);
    }
  }

  const presentIds = addedProducts.flatMap(({ id }) =>
    id === undefined ? [] : [id],
  );

  expect(new Set(presentIds).size).toBe(presentIds.length);

  const originalProductsSnapshot = addedProducts.map((product) => ({ ...product }));
  const expectedProducts = addedProducts.map((product) => ({ ...product }));
  const excludedProduct = expectedProducts.splice(1, 1)[0];

  expect(excludedProduct).toBeDefined();

  if (excludedProduct === undefined) {
    throw new Error('Не удалось выбрать товар для исключения из ожидаемого массива.');
  }

  expect(addedProducts).toEqual(originalProductsSnapshot);
  expect(expectedProducts).toHaveLength(addedProducts.length - 1);
  expect(expectedProducts.some((product) => isSameProduct(product, excludedProduct))).toBe(
    false,
  );

  await inventoryPage.openCart();
  await expect(page).toHaveURL(/\/cart\.html$/);

  const cartProductsBeforeSync = await cartPage.getProducts();

  expect(normalizeProducts(cartProductsBeforeSync)).toEqual(
    normalizeProducts(addedProducts),
  );
  expect(
    cartProductsBeforeSync.some((product) => isSameProduct(product, excludedProduct)),
  ).toBe(true);

  const extraProducts = cartProductsBeforeSync.filter(
    (cartProduct) =>
      !expectedProducts.some((expectedProduct) =>
        isSameProduct(cartProduct, expectedProduct),
      ),
  );

  expect(extraProducts).toHaveLength(1);
  expect(isSameProduct(extraProducts[0], excludedProduct)).toBe(true);

  for (const extraProduct of extraProducts) {
    await cartPage.removeProductByName(extraProduct.name);
  }

  const cartProductsAfterSync = await cartPage.getProducts();

  expect(normalizeProducts(cartProductsAfterSync)).toEqual(
    normalizeProducts(expectedProducts),
  );
  expect(
    cartProductsAfterSync.some((product) => isSameProduct(product, excludedProduct)),
  ).toBe(false);

  await cartPage.proceedToCheckout();
  await expect(page).toHaveURL(/\/checkout-step-one\.html$/);

  await checkoutInformationPage.submitInformation(CHECKOUT_INFORMATION);

  await expect(page).toHaveURL(/\/checkout-step-two\.html$/);
  await expect(page.getByTestId('checkout-summary-container')).toBeVisible();

  const overviewProducts = await checkoutOverviewPage.getProducts();
  const orderSummary = await checkoutOverviewPage.getOrderSummary();

  expect(normalizeProducts(overviewProducts)).toEqual(
    normalizeProducts(expectedProducts),
  );
  expect(orderSummary.paymentInformation).not.toBe('');
  expect(orderSummary.shippingInformation).not.toBe('');
  expect(Number.isFinite(orderSummary.tax)).toBe(true);
  expect(orderSummary.tax).toBeGreaterThanOrEqual(0);
  expect(Number.isFinite(orderSummary.total)).toBe(true);
  expect(orderSummary.total).toBeGreaterThan(0);

  const productsTotalInCents = overviewProducts.reduce(
    (sum, product) => sum + toMoneyCents(product.price),
    0,
  );

  expect(productsTotalInCents + toMoneyCents(orderSummary.tax)).toBe(
    toMoneyCents(orderSummary.total),
  );

  const orderData: OrderData = {
    products: overviewProducts,
    ...orderSummary,
  };

  await checkoutOverviewPage.finishOrder();

  await expect(page).toHaveURL(/\/checkout-complete\.html$/);
  await expect(page.getByTestId('checkout-complete-container')).toBeVisible();

  const completionMessage = await checkoutCompletePage.getCompletionMessage();

  expect(completionMessage).toBe('Thank you for your order!');

  const savedPdfPath = await checkoutCompletePage.downloadOrderPdfIfAvailable(
    PDF_OUTPUT_PATH,
  );

  if (savedPdfPath !== undefined) {
    await expectNonEmptyFile(savedPdfPath);
  } else {
    testInfo.annotations.push({
      type: 'limitation',
      description:
        'В текущей официальной версии SauceDemo отсутствует элемент "Generate PDF order". ' +
        'PDF не создан и не подменён программно.',
    });

    expect(await fileExists(PDF_OUTPUT_PATH)).toBe(false);
  }

  const savedXlsxPath = await xlsxService.createReport(orderData, XLSX_OUTPUT_PATH);
  await expectNonEmptyFile(savedXlsxPath);
});

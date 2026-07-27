import type { Locator, Page } from '@playwright/test';

import type { OrderData } from '../models/OrderData';
import type { Product } from '../models/Product';
import { parseMoney } from '../utils/parseMoney';

export type OrderSummary = Omit<OrderData, 'products'>;

export class CheckoutOverviewPage {
  private readonly overviewItems: Locator;

  public constructor(private readonly page: Page) {
    this.overviewItems = page.getByTestId('inventory-item');
  }

  public async getProducts(): Promise<Product[]> {
    await this.page.getByTestId('checkout-summary-container').waitFor({
      state: 'visible',
    });

    const products: Product[] = [];
    const itemLocators = await this.overviewItems.all();

    for (const item of itemLocators) {
      const name = (await item.getByTestId('inventory-item-name').innerText()).trim();
      const description = (
        await item.getByTestId('inventory-item-desc').innerText()
      ).trim();
      const priceText = (
        await item.getByTestId('inventory-item-price').innerText()
      ).trim();

      const product: Product = {
        name,
        description,
        price: parseMoney(priceText),
      };

      const stableId = await this.readStableProductId(item);

      if (stableId !== undefined) {
        product.id = stableId;
      }

      products.push(product);
    }

    return products;
  }

  public async getOrderSummary(): Promise<OrderSummary> {
    const paymentInformation = (
      await this.page.getByTestId('payment-info-value').innerText()
    ).trim();
    const shippingInformation = (
      await this.page.getByTestId('shipping-info-value').innerText()
    ).trim();
    const taxText = (await this.page.getByTestId('tax-label').innerText()).trim();
    const totalText = (await this.page.getByTestId('total-label').innerText()).trim();

    return {
      paymentInformation,
      shippingInformation,
      tax: parseMoney(taxText),
      total: parseMoney(totalText),
    };
  }

  public async finishOrder(): Promise<void> {
    await this.page.getByRole('button', { name: 'Finish', exact: true }).click();
  }

  private async readStableProductId(item: Locator): Promise<string | undefined> {
    const titleLink = item.getByTestId(/^item-\d+-title-link$/);

    if ((await titleLink.count()) !== 1) {
      return undefined;
    }

    const testId = await titleLink.getAttribute('data-test');
    const match = testId?.match(/^item-(\d+)-title-link$/);

    return match?.[1];
  }
}

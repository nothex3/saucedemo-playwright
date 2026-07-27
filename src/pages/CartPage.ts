import type { Locator, Page } from '@playwright/test';

import type { Product } from '../models/Product';
import { parseMoney } from '../utils/parseMoney';

export class CartPage {
  private readonly cartItems: Locator;

  public constructor(private readonly page: Page) {
    this.cartItems = page.getByTestId('inventory-item');
  }

  public async getProducts(): Promise<Product[]> {
    await this.page.getByTestId('cart-list').waitFor({ state: 'visible' });

    const products: Product[] = [];
    const cartItemLocators = await this.cartItems.all();

    for (const cartItem of cartItemLocators) {
      const name = (await cartItem.getByTestId('inventory-item-name').innerText()).trim();
      const description = (
        await cartItem.getByTestId('inventory-item-desc').innerText()
      ).trim();
      const priceText = (
        await cartItem.getByTestId('inventory-item-price').innerText()
      ).trim();

      const product: Product = {
        name,
        description,
        price: parseMoney(priceText),
      };

      const stableId = await this.readStableProductId(cartItem);

      if (stableId !== undefined) {
        product.id = stableId;
      }

      products.push(product);
    }

    return products;
  }

  public async removeProductByName(name: string): Promise<void> {
    const cartItem = this.getCartItemByName(name);
    const matchesCount = await cartItem.count();

    if (matchesCount === 0) {
      throw new Error(`Товар "${name}" не найден в корзине.`);
    }

    if (matchesCount > 1) {
      throw new Error(
        `Товар "${name}" найден в корзине неоднозначно: подходящих позиций ${matchesCount}.`,
      );
    }

    await cartItem.getByRole('button', { name: 'Remove', exact: true }).click();
    await cartItem.waitFor({ state: 'detached' });
  }

  public async proceedToCheckout(): Promise<void> {
    await this.page.getByRole('button', { name: 'Checkout', exact: true }).click();
  }

  private getCartItemByName(name: string): Locator {
    const exactName = this.page.getByTestId('inventory-item-name').filter({
      hasText: new RegExp(`^${this.escapeRegExp(name)}$`),
    });

    return this.cartItems.filter({ has: exactName });
  }

  private async readStableProductId(cartItem: Locator): Promise<string | undefined> {
    const titleLink = cartItem.getByTestId(/^item-\d+-title-link$/);

    if ((await titleLink.count()) !== 1) {
      return undefined;
    }

    const testId = await titleLink.getAttribute('data-test');
    const match = testId?.match(/^item-(\d+)-title-link$/);

    return match?.[1];
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

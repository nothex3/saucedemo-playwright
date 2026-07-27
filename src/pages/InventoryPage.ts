import type { Locator, Page } from '@playwright/test';

import type { Product } from '../models/Product';
import { parseMoney } from '../utils/parseMoney';

export class InventoryPage {
  private readonly productCards: Locator;

  public constructor(private readonly page: Page) {
    this.productCards = page.getByTestId('inventory-item');
  }

  public async addProductsByNames(names: readonly string[]): Promise<Product[]> {
    this.ensureNamesAreUnique(names);

    const products: Product[] = [];

    for (const requestedName of names) {
      const productCard = this.getProductCardByName(requestedName);
      const matchesCount = await productCard.count();

      if (matchesCount === 0) {
        throw new Error(`Товар "${requestedName}" не найден в каталоге.`);
      }

      if (matchesCount > 1) {
        throw new Error(
          `Товар "${requestedName}" найден неоднозначно: подходящих карточек ${matchesCount}.`,
        );
      }

      const name = (await productCard.getByTestId('inventory-item-name').innerText()).trim();
      const description = (
        await productCard.getByTestId('inventory-item-desc').innerText()
      ).trim();
      const priceText = (
        await productCard.getByTestId('inventory-item-price').innerText()
      ).trim();

      const product: Product = {
        name,
        description,
        price: parseMoney(priceText),
      };

      const stableId = await this.readStableProductId(productCard);

      if (stableId !== undefined) {
        product.id = stableId;
      }

      products.push(product);

      await productCard
        .getByRole('button', { name: 'Add to cart', exact: true })
        .click();
    }

    return products;
  }

  public async openCart(): Promise<void> {
    await this.page.getByTestId('shopping-cart-link').click();
  }

  private getProductCardByName(name: string): Locator {
    const exactName = this.page.getByTestId('inventory-item-name').filter({
      hasText: new RegExp(`^${this.escapeRegExp(name)}$`),
    });

    return this.productCards.filter({ has: exactName });
  }

  private async readStableProductId(productCard: Locator): Promise<string | undefined> {
    const titleLink = productCard.getByTestId(/^item-\d+-title-link$/);

    if ((await titleLink.count()) !== 1) {
      return undefined;
    }

    const testId = await titleLink.getAttribute('data-test');
    const match = testId?.match(/^item-(\d+)-title-link$/);

    return match?.[1];
  }

  private ensureNamesAreUnique(names: readonly string[]): void {
    const duplicates = names.filter((name, index) => names.indexOf(name) !== index);

    if (duplicates.length > 0) {
      throw new Error(
        `Названия товаров должны быть уникальными. Повторы: ${[
          ...new Set(duplicates),
        ].join(', ')}.`,
      );
    }
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

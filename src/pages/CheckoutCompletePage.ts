import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import type { Locator, Page } from '@playwright/test';

export class CheckoutCompletePage {
  public constructor(private readonly page: Page) {}

  public async getCompletionMessage(): Promise<string> {
    return (await this.page.getByTestId('complete-header').innerText()).trim();
  }

  /**
   * Downloads an order PDF only when the current SauceDemo deployment exposes
   * a real button or link whose accessible name mentions PDF.
   *
   * The official sample-app-web source currently has no such control, so the
   * method returns undefined instead of creating or substituting a PDF locally.
   */
  public async downloadOrderPdfIfAvailable(
    outputPath: string,
  ): Promise<string | undefined> {
    const trigger = await this.resolvePdfDownloadTrigger();

    if (trigger === undefined) {
      return undefined;
    }

    await mkdir(dirname(outputPath), { recursive: true });

    const [download] = await Promise.all([
      this.page.waitForEvent('download'),
      trigger.click(),
    ]);

    const failure = await download.failure();

    if (failure !== null) {
      throw new Error(`Не удалось скачать PDF заказа: ${failure}`);
    }

    await download.saveAs(outputPath);

    return outputPath;
  }

  private async resolvePdfDownloadTrigger(): Promise<Locator | undefined> {
    const accessibleName = /\bpdf\b/i;
    const button = this.page.getByRole('button', { name: accessibleName });
    const link = this.page.getByRole('link', { name: accessibleName });
    const buttonCount = await button.count();
    const linkCount = await link.count();
    const totalCount = buttonCount + linkCount;

    if (totalCount === 0) {
      return undefined;
    }

    if (totalCount > 1) {
      throw new Error(
        `Элемент скачивания PDF найден неоднозначно: совпадений ${totalCount}.`,
      );
    }

    return buttonCount === 1 ? button : link;
  }
}

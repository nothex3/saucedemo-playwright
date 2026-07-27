import type { Page } from '@playwright/test';

import type { CheckoutInformation } from '../models/CheckoutInformation';

export class CheckoutInformationPage {
  public constructor(private readonly page: Page) {}

  public async submitInformation(data: CheckoutInformation): Promise<void> {
    await this.page.getByTestId('firstName').fill(data.firstName);
    await this.page.getByTestId('lastName').fill(data.lastName);
    await this.page.getByTestId('postalCode').fill(data.postalCode);
    await this.page.getByRole('button', { name: 'Continue', exact: true }).click();
  }
}

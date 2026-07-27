import type { Page } from '@playwright/test';

export class LoginPage {
  public constructor(private readonly page: Page) {}

  public async open(): Promise<void> {
    await this.page.goto('/');
  }

  public async login(username: string, password: string): Promise<void> {
    await this.page.getByTestId('username').fill(username);
    await this.page.getByTestId('password').fill(password);
    await this.page.getByRole('button', { name: 'Login', exact: true }).click();
  }
}

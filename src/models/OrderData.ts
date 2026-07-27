import type { Product } from './Product';

export interface OrderData {
  products: Product[];
  paymentInformation: string;
  shippingInformation: string;
  tax: number;
  total: number;
}
